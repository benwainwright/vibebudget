import { attempt } from '#src/attempt.ts';
import {
  required,
  autoBudget,
  groupBy,
  newlyOverfunded,
  toIsoDate,
  type AutoBudgetInput,
  type AutoBudgetResult,
  type Category,
  messageOf,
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
import { potMoves, RUN_TIMEOUT_MS, runRecord } from './run-record.ts';
import type {
  AutoBudgetOutcome,
  AutoBudgetRun,
  AutoBudgetRunRecord,
  AutoBudgetTrigger,
  BeforeSync,
  OverfundedCategory,
  SyncSource,
} from './types.ts';

export const KEPT_RUNS = 200;
export const SHOWN_RUNS = 10;

export const AUTO_BUDGET_LOCK = { holdMs: RUN_TIMEOUT_MS, waitMs: 60_000, pollMs: 500 };
const LOCK_KEY = 'autoBudgetLock';

const SEEN_KEY = 'autoBudgetSeen';

interface SyncRun {
  run: AutoBudgetRun;
  categories: OverfundedCategory[];
}

const nameOf = (categories: readonly Category[], id: string): string => required(categories.find((category) => category.id === id)).name;

interface OutcomeOfInput {
  autoBudgetResult: AutoBudgetResult;
  categories: readonly Category[];
  pots: AutoBudgetRun['pots'];
}

function outcomeOf({
  autoBudgetResult: { available, assigned, left, periods, steps },
  categories,
  pots,
}: OutcomeOfInput): AutoBudgetOutcome {
  const named = steps.map((step) => ({ ...step, categoryName: nameOf(categories, step.categoryId) }));
  return { available, assigned, left, periods, steps: named, pots: potMoves(pots) };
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
    return this.inTurn(
      () => this.runNow({ kind: 'manual' }),
      () => {
        throw new BadRequestError('Auto budget is already running. Try again in a minute.');
      },
    );
  }

  public async beforeSync(): Promise<BeforeSync | null> {
    const { autoBudgetOnIncome } = await this.pots.settings();
    if (!autoBudgetOnIncome) {
      return null;
    }
    const { budget, paid } = await this.input();
    return { transactions: budget.transactions, paid };
  }

  public async afterSync({ results, via, origin, before }: AfterSyncInput): Promise<AutoBudgetRun | null> {
    if (!before) {
      return null;
    }
    const income = results.flatMap((result) => result.income ?? []);
    const overfunded = income.length === 0 ? await this.overfundedSince(before) : [];
    if (income.length === 0 && overfunded.length === 0) {
      return null;
    }
    const done = await this.runForSync({ income, via, before });
    if (!done) {
      return null;
    }
    const { run, categories } = done;
    if (via !== 'sync' || categories.length > 0) {
      await this.warnings.notify(runNotice({ run, income, categories }), origin);
    }
    return run;
  }

  public async recent(): Promise<{ runs: AutoBudgetRunRecord[]; running: boolean; unseen: number }> {
    const [rows, seen] = await Promise.all([
      this.repository.autoBudgetRuns.recentAutoBudgetRuns(SHOWN_RUNS),
      this.repository.settings.getSetting<string>(SEEN_KEY),
    ]);
    const runs = rows.map((row) => runRecord(row, this.now()));
    const isUnseen = ({ trigger, startedAt }: AutoBudgetRunRecord) => trigger.kind !== 'manual' && (seen === null || startedAt > seen);
    return { runs, running: runs.some((run) => run.status === 'running'), unseen: runs.filter((run) => isUnseen(run)).length };
  }

  public async markSeen(startedAt: string): Promise<void> {
    const seen = await this.repository.settings.getSetting<string>(SEEN_KEY);
    if (seen === null || startedAt > seen) {
      await this.repository.settings.setSetting(SEEN_KEY, startedAt);
    }
  }

  private inTurn<T>(work: () => Promise<T>, busy: () => T): Promise<T> {
    return withLock({ repository: this.repository, key: LOCK_KEY, times: AUTO_BUDGET_LOCK, now: this.now, work, busy });
  }

  private async input(): Promise<AutoBudgetInput> {
    const today = toIsoDate(this.now());
    const [budget, schedules, matches] = await Promise.all([
      this.repository.budget.budgetInput(today),
      this.repository.schedules.listRecurring(),
      this.repository.schedules.recurringMatches(),
    ]);
    const bySchedule = groupBy(matches, (match) => required(match.recurringId));
    const paid = new Map([...bySchedule].map(([id, paidBy]) => [id, paidBy.map((match) => match.date)]));
    return { budget, schedules, paid, today };
  }

  private async runNow(trigger: AutoBudgetTrigger): Promise<AutoBudgetRun> {
    const id = randomUUID();
    await this.repository.autoBudgetRuns.startAutoBudgetRun({ id, trigger, startedAt: this.now().toISOString() }, KEPT_RUNS);
    try {
      const input = await this.input();
      const result = autoBudget(input);
      await this.assignAll(result);
      const pots = await attempt(
        () => this.pots.run(),
        (error) => ({ error: messageOf(error) }),
      );
      await this.finish({ id, outcome: outcomeOf({ autoBudgetResult: result, categories: input.budget.categories, pots }), error: null });
      return { ...result, id, pots };
    } catch (error) {
      await this.finish({ id, outcome: null, error: messageOf(error) });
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

  private async overfundedSince(before: BeforeSync): Promise<OverfundedCategory[]> {
    const input = await this.input();
    return newlyOverfunded(input, before).map(({ categoryId, amount }) => ({ name: nameOf(input.budget.categories, categoryId), amount }));
  }

  private async runForSync({ income, via, before }: RunForSyncInput): Promise<SyncRun | null> {
    return this.inTurn<SyncRun | null>(
      async () => {
        const categories = await this.overfundedSince(before);
        if (income.length === 0 && categories.length === 0) {
          return null;
        }
        const run = await this.runNow(income.length > 0 ? { kind: 'income', via, income } : { kind: 'overfunded', via, categories });
        return { run, categories };
      },
      () => {
        logEvent({ area: 'auto-budget', message: 'Skipped: another run was still going', details: { via } });
        return null;
      },
    );
  }
}
