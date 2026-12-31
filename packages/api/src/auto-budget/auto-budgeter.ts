import { attempt } from '#src/attempt.ts';
import {
  requirePresent,
  computeAutoBudget,
  getDayPartOf,
  getMonthOf,
  listNewlyOverfunded,
  buildPaidDates,
  toIsoDate,
  type AutoBudgetInput,
  type AutoBudgetResult,
  type Category,
  type Month,
  getMessage,
} from '@budget/core';
import { randomUUID } from 'node:crypto';
import type { IncomeArrived, SyncResult } from '#src/bank-service/types.ts';
import { BadRequestError } from '#src/errors.ts';
import { withLock } from '#src/lock.ts';
import { logEvent } from '#src/log.ts';
import type { PotSync } from '#src/pot-sync/pot-sync.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { Warnings } from '#src/warnings/warnings.ts';
import { runNotice } from './notice.ts';
import { findIncomeToRetry, readRecentRuns, type RecentRuns, SEEN_KEY } from './recent-runs.ts';
import { findPotMoves, RUN_TIMEOUT_MS } from './run-record.ts';
import type { AutoBudgetOutcome, AutoBudgetRun, AutoBudgetTrigger, BeforeSync, OverfundedCategory, SyncSource } from './types.ts';

export const KEPT_RUNS = 200;

export const AUTO_BUDGET_LOCK = { holdMs: RUN_TIMEOUT_MS, waitMs: 60_000, pollMs: 500 };
const LOCK_KEY = 'autoBudgetLock';

const FIRST_DAY = '01';

interface ReasonToRun {
  trigger: AutoBudgetTrigger;
  categories: OverfundedCategory[];
}

interface SyncRun extends ReasonToRun {
  run: AutoBudgetRun;
}

function isWorthTelling({ run, trigger, categories }: SyncRun, via: SyncSource): boolean {
  return trigger.kind === 'month' ? run.assigned > 0 || run.freed > 0 : via !== 'sync' || categories.length > 0;
}

const nameOf = (categories: readonly Category[], id: string): string =>
  requirePresent(categories.find((category) => category.id === id)).name;

interface OutcomeOfInput {
  autoBudgetResult: AutoBudgetResult;
  categories: readonly Category[];
  pots: AutoBudgetRun['pots'];
}

function buildOutcomeOf({
  autoBudgetResult: { putBack, available, assigned, left, periods, steps },
  categories,
  pots,
}: OutcomeOfInput): AutoBudgetOutcome {
  const named = steps.map((step) => ({ ...step, categoryName: nameOf(categories, step.categoryId) }));
  return { putBack, available, assigned, left, periods, steps: named, pots: findPotMoves(pots) };
}

interface AfterSyncInput {
  results: readonly SyncResult[];
  via: SyncSource;
  origin: string;
  before: BeforeSync | null;
}

interface RunForSyncInput {
  income: IncomeArrived[];
  via: SyncSource;
  before: BeforeSync;
}

interface AutoBudgeterParts {
  repository: Repository;
  pots: PotSync;
  now: () => Date;
  warnings: Warnings;
}

export class AutoBudgeter {
  private readonly repository: Repository;
  private readonly pots: PotSync;
  private readonly now: () => Date;
  private readonly warnings: Warnings;

  public constructor({ repository, pots, now, warnings }: AutoBudgeterParts) {
    this.repository = repository;
    this.pots = pots;
    this.now = now;
    this.warnings = warnings;
  }

  public async run(): Promise<AutoBudgetRun> {
    return this.runInTurn(
      () => this.runNow({ kind: 'manual' }),
      () => {
        throw new BadRequestError('Auto budget is already running. Try again in a minute.');
      },
    );
  }

  public async readBeforeSync(): Promise<BeforeSync | null> {
    const { autoBudgetOnIncome } = await this.pots.readSettings();
    if (!autoBudgetOnIncome) {
      return null;
    }
    const { budget, paid } = await this.readInput();
    return { transactions: budget.transactions, paid };
  }

  public async runAfterSync({ results, via, origin, before }: AfterSyncInput): Promise<AutoBudgetRun | null> {
    if (!before) {
      return null;
    }
    const income = results.flatMap((result) => result.income ?? []);
    if (income.length === 0 && !(await this.findReasonToRun({ income, via, before }))) {
      return null;
    }
    const done = await this.runForSync({ income, via, before });
    if (!done) {
      return null;
    }
    const { run, trigger, categories } = done;
    if (isWorthTelling(done, via)) {
      const sharedOut = trigger.kind === 'income' ? trigger.income : [];
      await this.warnings.notify(runNotice({ run, income: sharedOut, categories }), origin);
    }
    return run;
  }

  public async isNewMonthDue(): Promise<boolean> {
    const today = toIsoDate(this.now());
    if (getDayPartOf(today) !== FIRST_DAY) {
      return false;
    }
    const { autoBudgetOnIncome } = await this.pots.readSettings();
    return autoBudgetOnIncome && !(await this.hasSharedOutIn(getMonthOf(today)));
  }

  public listRecent(): Promise<RecentRuns> {
    return readRecentRuns(this.repository, this.now());
  }

  public async markSeen(startedAt: string): Promise<void> {
    const seen = await this.repository.settings.getSetting<string>(SEEN_KEY);
    if (seen === null || startedAt > seen) {
      await this.repository.settings.setSetting(SEEN_KEY, startedAt);
    }
  }

  private async hasSharedOutIn(month: Month): Promise<boolean> {
    const lastStarted = await this.repository.autoBudgetRuns.findLastCompletedRunStart();
    return lastStarted !== null && getMonthOf(toIsoDate(new Date(lastStarted))) === month;
  }

  private async findReasonToRun({ income: arrived, via, before }: RunForSyncInput): Promise<ReasonToRun | null> {
    const categories = await this.listOverfundedSince(before);
    const income = [...(await findIncomeToRetry(this.repository, this.now())), ...arrived];
    if (income.length > 0) {
      return { trigger: { kind: 'income', via, income }, categories };
    }
    if (categories.length > 0) {
      return { trigger: { kind: 'overfunded', via, categories }, categories };
    }
    const isStartingMonth = via === 'daily sync' && (await this.isNewMonthDue());
    return isStartingMonth ? { trigger: { kind: 'month', month: getMonthOf(toIsoDate(this.now())) }, categories } : null;
  }

  private runInTurn<Value>(work: () => Promise<Value>, busy: () => Value): Promise<Value> {
    return withLock({ repository: this.repository, key: LOCK_KEY, times: AUTO_BUDGET_LOCK, now: this.now, work, busy });
  }

  private async readInput(): Promise<AutoBudgetInput> {
    const today = toIsoDate(this.now());
    const [budget, schedules, matches] = await Promise.all([
      this.repository.budget.readBudgetInput(today),
      this.repository.schedules.listRecurring(),
      this.repository.schedules.listRecurringMatches(),
    ]);
    return { budget, schedules, paid: buildPaidDates(matches), today };
  }

  private async runNow(trigger: AutoBudgetTrigger): Promise<AutoBudgetRun> {
    const id = randomUUID();
    await this.repository.autoBudgetRuns.startAutoBudgetRun({ id, trigger, startedAt: this.now().toISOString() }, KEPT_RUNS);
    try {
      const input = await this.readInput();
      const result = computeAutoBudget(input);
      await this.assignAll(result);
      const pots = await attempt(
        () => this.pots.run(),
        (error) => ({ error: getMessage(error) }),
      );
      await this.finish({
        id,
        outcome: buildOutcomeOf({ autoBudgetResult: result, categories: input.budget.categories, pots }),
        error: null,
      });
      return { ...result, id, pots };
    } catch (error) {
      await this.finish({ id, outcome: null, error: getMessage(error) });
      throw error;
    }
  }

  private async assignAll({ assignments }: AutoBudgetResult): Promise<void> {
    for (const { month, categoryId, amount } of assignments) {
      const already = await this.repository.assignments.getAssigned(month, categoryId);
      await this.repository.assignments.assign({ month, categoryId, amount: already + amount });
    }
  }

  private async finish({ id, outcome, error }: { id: string; outcome: AutoBudgetOutcome | null; error: string | null }): Promise<void> {
    await this.repository.autoBudgetRuns.finishAutoBudgetRun(id, { finishedAt: this.now().toISOString(), outcome, error });
  }

  private async listOverfundedSince(before: BeforeSync): Promise<OverfundedCategory[]> {
    const input = await this.readInput();
    return listNewlyOverfunded(input, before).map(({ categoryId, amount }) => ({
      name: nameOf(input.budget.categories, categoryId),
      amount,
    }));
  }

  private async runForSync({ income, via, before }: RunForSyncInput): Promise<SyncRun | null> {
    return this.runInTurn<SyncRun | null>(
      async () => {
        const reason = await this.findReasonToRun({ income, via, before });
        return reason && { ...reason, run: await this.runNow(reason.trigger) };
      },
      () => {
        logEvent({ area: 'auto-budget', message: 'Skipped: another run was still going', details: { via } });
        return null;
      },
    );
  }
}
