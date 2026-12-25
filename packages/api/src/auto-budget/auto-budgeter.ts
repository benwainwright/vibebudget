import { autoBudget, groupBy, newlyOverfunded, toIsoDate, type AutoBudgetInput, type AutoBudgetResult, type Category } from '@budget/core';
import { randomUUID } from 'node:crypto';
import type { IncomeArrived, SyncResult } from '../bank-service/index.ts';
import { BadRequestError, messageOf } from '../errors.ts';
import { withLock } from '../lock.ts';
import { logEvent } from '../log.ts';
import type { PotSync } from '../pot-sync/index.ts';
import type { Repository } from '../repository/index.ts';
import type { Warnings } from '../warnings/index.ts';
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

/** How many runs are kept. */
export const KEPT_RUNS = 200;
/** How many the notice above every page is sent; the history page has them all. */
export const SHOWN_RUNS = 10;

/**
 * Runs take turns, as several webhooks can arrive at once: two at the same
 * time would both take back the same money. It's held for as long as the
 * function running it can last.
 */
export const AUTO_BUDGET_LOCK = { holdMs: RUN_TIMEOUT_MS, waitMs: 60_000, pollMs: 500 };
const LOCK_KEY = 'autoBudgetLock';

/** When you last looked at what auto budget did: the start of the newest run you'd seen. */
const SEEN_KEY = 'autoBudgetSeen';

/** A run a sync set off, and what it had left overfunded. */
interface SyncRun {
  run: AutoBudgetRun;
  categories: OverfundedCategory[];
}

const nameOf = (categories: readonly Category[], id: string): string =>
  (categories.find((category) => category.id === id) as Category).name;

function outcomeOf(
  { available, assigned, left, periods, steps }: AutoBudgetResult,
  categories: readonly Category[],
  pots: AutoBudgetRun['pots'],
): AutoBudgetOutcome {
  const named = steps.map((step) => ({ ...step, categoryName: nameOf(categories, step.categoryId) }));
  return { available, assigned, left, periods, steps: named, pots: potMoves(pots) };
}

/** Runs auto budget against the saved budget and saves what it assigns, keeping a record of what it did and why. */
export class AutoBudgeter {
  constructor(
    private readonly repository: Repository,
    private readonly pots: PotSync,
    private readonly now: () => Date,
    private readonly warnings: Warnings,
  ) {}

  /** Runs it because you asked. */
  async run(): Promise<AutoBudgetRun> {
    return this.inTurn(
      () => this.runNow({ kind: 'manual' }),
      () => {
        throw new BadRequestError('Auto budget is already running. Try again in a minute.');
      },
    );
  }

  private inTurn<T>(work: () => Promise<T>, busy: () => T): Promise<T> {
    return withLock(this.repository, LOCK_KEY, AUTO_BUDGET_LOCK, this.now, work, busy);
  }

  /** What auto budget works from: the budget, the schedules, and which payments have been made. */
  private async input(): Promise<AutoBudgetInput> {
    const today = toIsoDate(this.now());
    const [budget, schedules, matches] = await Promise.all([
      this.repository.budget.budgetInput(today),
      this.repository.schedules.listRecurring(),
      this.repository.schedules.recurringMatches(),
    ]);
    const bySchedule = groupBy(matches, (match) => match.recurringId as string);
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
      // Pots are only brought into line once every assignment is in, so money moves once.
      const pots = await this.pots.run().catch((error: unknown) => ({ error: messageOf(error) }));
      await this.finish(id, outcomeOf(result, input.budget.categories, pots), null);
      return { ...result, id, pots };
    } catch (error) {
      await this.finish(id, null, messageOf(error));
      throw error;
    }
  }

  private async assignAll({ assignments }: AutoBudgetResult): Promise<void> {
    for (const { month, categoryId, amount } of assignments) {
      const already = await this.repository.assignments.getAssigned(month, categoryId);
      await this.repository.assignments.assign(month, categoryId, already + amount);
    }
  }

  private async finish(id: string, outcome: AutoBudgetOutcome | null, error: string | null): Promise<void> {
    await this.repository.autoBudgetRuns.finishAutoBudgetRun(id, { finishedAt: this.now().toISOString(), outcome, error });
  }

  /** What the ledger holds now, for `afterSync` to compare with; null when auto budget doesn't run by itself. */
  async beforeSync(): Promise<BeforeSync | null> {
    if (!(await this.pots.settings()).autoBudgetOnIncome) return null;
    const { budget, paid } = await this.input();
    return { transactions: budget.transactions, paid };
  }

  /** The categories a sync has left overfunded that weren't before it. */
  private async overfundedSince(before: BeforeSync): Promise<OverfundedCategory[]> {
    const input = await this.input();
    return newlyOverfunded(input, before).map(({ categoryId, amount }) => ({ name: nameOf(input.budget.categories, categoryId), amount }));
  }

  /**
   * Runs auto budget after a sync that brought in income, or left a category
   * overfunded, if that's switched on. Your devices get a push notification
   * that opens what it did and why, unless it was income from a sync you
   * started, which you're there to see.
   */
  async afterSync(
    results: readonly SyncResult[],
    via: SyncSource,
    origin: string,
    before: BeforeSync | null,
  ): Promise<AutoBudgetRun | null> {
    if (!before) return null;
    const income = results.flatMap((result) => result.income ?? []);
    if (income.length === 0 && (await this.overfundedSince(before)).length === 0) return null;
    const done = await this.runForSync(income, via, before);
    if (!done) return null;
    const { run, categories } = done;
    if (via !== 'sync' || categories.length > 0) await this.warnings.notify(runNotice(run, income, categories), origin);
    return run;
  }

  private async runForSync(income: IncomeArrived[], via: SyncSource, before: BeforeSync): Promise<SyncRun | null> {
    return this.inTurn<SyncRun | null>(
      async () => {
        // Looked at once it's our turn, as the run before may have taken the money back already.
        const categories = await this.overfundedSince(before);
        if (income.length === 0 && categories.length === 0) return null;
        const run = await this.runNow(income.length > 0 ? { kind: 'income', via, income } : { kind: 'overfunded', via, categories });
        return { run, categories };
      },
      () => {
        logEvent('auto-budget', 'Skipped: another run was still going', { via });
        return null;
      },
    );
  }

  /** The most recent runs, newest first: whether one is running, and how many set off by a sync you haven't seen. */
  async recent(): Promise<{ runs: AutoBudgetRunRecord[]; running: boolean; unseen: number }> {
    const [rows, seen] = await Promise.all([
      this.repository.autoBudgetRuns.recentAutoBudgetRuns(SHOWN_RUNS),
      this.repository.settings.getSetting<string>(SEEN_KEY),
    ]);
    const runs = rows.map((row) => runRecord(row, this.now()));
    // Runs you started yourself, you saw as they happened.
    const isUnseen = ({ trigger, startedAt }: AutoBudgetRunRecord) => trigger.kind !== 'manual' && (seen === null || startedAt > seen);
    return { runs, running: runs.some((run) => run.status === 'running'), unseen: runs.filter(isUnseen).length };
  }

  /** Notes that you've seen the runs up to the one started at `startedAt`. */
  async markSeen(startedAt: string): Promise<void> {
    const seen = await this.repository.settings.getSetting<string>(SEEN_KEY);
    if (seen === null || startedAt > seen) await this.repository.settings.setSetting(SEEN_KEY, startedAt);
  }
}
