import {
  autoBudget,
  formatMoney,
  newlyOverfunded,
  toIsoDate,
  type AutoBudgetInput,
  type AutoBudgetPeriod,
  type AutoBudgetResult,
  type AutoBudgetStep,
  type IsoDate,
  type Minor,
} from '@budget/core';
import { randomUUID } from 'node:crypto';
import type { IncomeArrived, SyncResult } from './bank-service.ts';
import { BadRequestError } from './errors.ts';
import { withLock } from './lock.ts';
import { logEvent } from './log.ts';
import type { PotSync, PotSyncResult } from './pot-sync.ts';
import type { Repository } from './repository/index.ts';
import type { Warnings } from './warnings.ts';

export interface AutoBudgetRun extends AutoBudgetResult {
  /** The run's id, to find what it did later. */
  id: string;
  /** What the pot sync did once everything was assigned. */
  pots: PotSyncResult | { error: string };
}

/** How a sync that set auto budget off was started: by Monzo's webhook, by you, or by the jobs that run every minute and every day. */
export type SyncSource = 'webhook' | 'sync' | 'quick sync' | 'daily sync';

/** A category a sync left overfunded, and what it could spare. */
export interface OverfundedCategory {
  name: string;
  amount: Minor;
}

/** What set auto budget off: you, income arriving, or a sync leaving categories overfunded. */
export type AutoBudgetTrigger =
  | { kind: 'manual' }
  | { kind: 'income'; via: SyncSource; income: IncomeArrived[] }
  | { kind: 'overfunded'; via: SyncSource; categories: OverfundedCategory[] };

/** What the ledger held before a sync, to tell what the sync changed. */
export type BeforeSync = Pick<AutoBudgetInput['budget'], 'transactions'> & Pick<AutoBudgetInput, 'paid'>;

/** A move of money between the account and a pot, made after auto budget. */
export interface PotMove {
  name: string;
  /** Positive into the pot, negative out of it. */
  amount: Minor;
  error: string | null;
}

/** What a run of auto budget did, and why, kept so the app can explain it afterwards. */
export interface AutoBudgetOutcome {
  /** What there was to share out. */
  available: Minor;
  assigned: Minor;
  /** Ready to Assign left over. */
  left: Minor;
  periods: AutoBudgetPeriod[];
  /** Each amount it gave a category or took back (negative), in the order it did, with the category's name then. */
  steps: (AutoBudgetStep & { categoryName: string })[];
  /** Money moved between pots afterwards; null when moving money is switched off. */
  pots: { moves: PotMove[]; error: string | null } | null;
}

/** A run of auto budget, as the app shows it. */
export interface AutoBudgetRunRecord {
  id: string;
  trigger: AutoBudgetTrigger;
  status: 'running' | 'done' | 'failed';
  startedAt: string;
  finishedAt: string | null;
  outcome: AutoBudgetOutcome | null;
  error: string | null;
}

/** How many runs are kept. */
export const KEPT_RUNS = 200;
/** How many the notice above every page is sent; the history page has them all. */
export const SHOWN_RUNS = 10;
/** A run that hasn't finished after this long has stopped: the function running it timed out. */
export const RUN_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Runs take turns, as several webhooks can arrive at once: two at the same
 * time would both take back the same money. It's held for as long as the
 * function running it can last.
 */
export const AUTO_BUDGET_LOCK = { holdMs: RUN_TIMEOUT_MS, waitMs: 60_000, pollMs: 500 };
const LOCK_KEY = 'autoBudgetLock';

/** When you last looked at what auto budget did: the start of the newest run you'd seen. */
const SEEN_KEY = 'autoBudgetSeen';

/** What the pot sync did, naming the pots money moved between. */
export function potMoves(result: PotSyncResult | { error: string }): AutoBudgetOutcome['pots'] {
  if ('error' in result) return { moves: [], error: result.error };
  if (!result.live) return null;
  if (result.busy) return { moves: [], error: 'Another pot sync was still moving money' };
  const name = (potId: string) => result.plan?.pots.find((pot) => pot.potId === potId)?.name ?? 'A pot';
  return { moves: result.made.map((made) => ({ name: name(made.potId), amount: made.amount, error: made.error })), error: null };
}

/** A run as the database keeps it. */
export interface SavedRun {
  id: string;
  trigger: unknown;
  startedAt: string;
  finishedAt: string | null;
  outcome: unknown;
  error: string | null;
}

/** A saved run as the app shows it: one that never finished has stopped, once it's had long enough. */
export function runRecord(row: SavedRun, now: Date): AutoBudgetRunRecord {
  const stopped = row.finishedAt === null && now.getTime() - new Date(row.startedAt).getTime() > RUN_TIMEOUT_MS;
  const status = row.finishedAt === null ? (stopped ? 'failed' : 'running') : row.error === null ? 'done' : 'failed';
  return {
    id: row.id,
    trigger: row.trigger as AutoBudgetTrigger,
    status,
    startedAt: new Date(row.startedAt).toISOString(),
    finishedAt: row.finishedAt === null ? null : new Date(row.finishedAt).toISOString(),
    outcome: row.outcome as AutoBudgetOutcome | null,
    error: stopped ? 'It stopped before it finished' : row.error,
  };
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
      this.repository.budgetInput(today),
      this.repository.listRecurring(),
      this.repository.recurringMatches(),
    ]);
    const paid = new Map<string, IsoDate[]>();
    for (const match of matches) paid.set(match.recurringId as string, [...(paid.get(match.recurringId as string) ?? []), match.date]);
    return { budget, schedules, paid, today };
  }

  private async runNow(trigger: AutoBudgetTrigger): Promise<AutoBudgetRun> {
    const id = randomUUID();
    await this.repository.startAutoBudgetRun({ id, trigger, startedAt: this.now().toISOString() }, KEPT_RUNS);
    try {
      const input = await this.input();
      const { budget } = input;
      const result = autoBudget(input);
      for (const { month, categoryId, amount } of result.assignments) {
        await this.repository.assign(month, categoryId, (await this.repository.getAssigned(month, categoryId)) + amount);
      }
      // Pots are only brought into line once every assignment is in, so money moves once.
      const pots = await this.pots.run().catch((error: Error) => ({ error: error.message }));
      const names = new Map(budget.categories.map((category) => [category.id, category.name]));
      const outcome: AutoBudgetOutcome = {
        available: result.available,
        assigned: result.assigned,
        left: result.left,
        periods: result.periods,
        steps: result.steps.map((step) => ({ ...step, categoryName: names.get(step.categoryId) as string })),
        pots: potMoves(pots),
      };
      await this.repository.finishAutoBudgetRun(id, { finishedAt: this.now().toISOString(), outcome, error: null });
      return { ...result, id, pots };
    } catch (error) {
      await this.repository.finishAutoBudgetRun(id, {
        finishedAt: this.now().toISOString(),
        outcome: null,
        error: (error as Error).message,
      });
      throw error;
    }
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
    const names = new Map(input.budget.categories.map((category) => [category.id, category.name]));
    return newlyOverfunded(input, before).map(({ categoryId, amount }) => ({ name: names.get(categoryId) as string, amount }));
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
    const done = await this.inTurn(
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
    if (!done) return null;
    const { run, categories } = done;
    if (via !== 'sync' || categories.length > 0) {
      const [paid] = income;
      const [over] = categories;
      const why = [
        ...(paid ? [income.length === 1 ? `${paid.payee} came in.` : `${income.length} payments came in.`] : []),
        ...(over
          ? [
              categories.length === 1
                ? `${over.name} became overfunded by ${formatMoney(over.amount)}.`
                : `${categories.length} categories became overfunded.`,
            ]
          : []),
      ];
      await this.warnings.notify(
        {
          card: 'autoBudget',
          title:
            run.assigned > 0
              ? `Auto budget assigned ${formatMoney(run.assigned)}`
              : run.freed > 0
                ? `Auto budget put ${formatMoney(run.freed)} back in Ready to Assign`
                : 'Auto budget had nothing to assign',
          body: `${why.join(' ')} Tap to see what it did and why.`,
          url: `/history?show=auto&run=${run.id}`,
        },
        origin,
      );
    }
    return run;
  }

  /** The most recent runs, newest first: whether one is running, and how many set off by a sync you haven't seen. */
  async recent(): Promise<{ runs: AutoBudgetRunRecord[]; running: boolean; unseen: number }> {
    const [rows, seen] = await Promise.all([
      this.repository.recentAutoBudgetRuns(SHOWN_RUNS),
      this.repository.getSetting<string>(SEEN_KEY),
    ]);
    const runs = rows.map((row) => runRecord(row, this.now()));
    return {
      runs,
      running: runs.some((run) => run.status === 'running'),
      // Runs you started yourself, you saw as they happened.
      unseen: runs.filter((run) => run.trigger.kind !== 'manual' && (seen === null || run.startedAt > seen)).length,
    };
  }

  /** Notes that you've seen the runs up to the one started at `startedAt`. */
  async markSeen(startedAt: string): Promise<void> {
    const seen = await this.repository.getSetting<string>(SEEN_KEY);
    if (seen === null || startedAt > seen) await this.repository.setSetting(SEEN_KEY, startedAt);
  }
}
