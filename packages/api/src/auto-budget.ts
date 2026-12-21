import {
  autoBudget,
  formatMoney,
  toIsoDate,
  type AutoBudgetPeriod,
  type AutoBudgetResult,
  type AutoBudgetStep,
  type IsoDate,
  type Minor,
} from '@budget/core';
import { randomUUID } from 'node:crypto';
import type { IncomeArrived, SyncResult } from './bank-service.ts';
import type { PotSync, PotSyncResult } from './pot-sync.ts';
import type { Repository } from './repository/index.ts';
import type { Warnings } from './warnings.ts';

export interface AutoBudgetRun extends AutoBudgetResult {
  /** The run's id, to find what it did later. */
  id: string;
  /** What the pot sync did once everything was assigned. */
  pots: PotSyncResult | { error: string };
}

/** How a sync that brought in income was started: by Monzo's webhook, by you, or by the daily job. */
export type SyncSource = 'webhook' | 'sync' | 'daily sync';

/** What set auto budget off: you, or income arriving. */
export type AutoBudgetTrigger = { kind: 'manual' } | { kind: 'income'; via: SyncSource; income: IncomeArrived[] };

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
export const KEPT_RUNS = 30;
/** How many the app is sent. */
export const SHOWN_RUNS = 10;
/** A run that hasn't finished after this long has stopped: the function running it timed out. */
export const RUN_TIMEOUT_MS = 5 * 60 * 1000;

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

/** Runs auto budget against the saved budget and saves what it assigns, keeping a record of what it did and why. */
export class AutoBudgeter {
  constructor(
    private readonly repository: Repository,
    private readonly pots: PotSync,
    private readonly now: () => Date,
    private readonly warnings: Warnings,
  ) {}

  async run(trigger: AutoBudgetTrigger = { kind: 'manual' }): Promise<AutoBudgetRun> {
    const id = randomUUID();
    await this.repository.startAutoBudgetRun({ id, trigger, startedAt: this.now().toISOString() }, KEPT_RUNS);
    try {
      const [budget, schedules, matches] = await Promise.all([
        this.repository.budgetInput(toIsoDate(this.now())),
        this.repository.listRecurring(),
        this.repository.recurringMatches(),
      ]);
      const paid = new Map<string, IsoDate[]>();
      for (const match of matches) paid.set(match.recurringId as string, [...(paid.get(match.recurringId as string) ?? []), match.date]);

      const result = autoBudget({ budget, schedules, paid, today: toIsoDate(this.now()) });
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

  /**
   * Runs auto budget after a sync that brought in income, if that's switched
   * on. When it ran without you there to see it, your devices get a push
   * notification that opens what it did and why.
   */
  async afterSync(results: readonly SyncResult[], via: SyncSource, origin: string): Promise<AutoBudgetRun | null> {
    const income = results.flatMap((result) => result.income ?? []);
    if (income.length === 0) return null;
    if (!(await this.pots.settings()).autoBudgetOnIncome) return null;
    const run = await this.run({ kind: 'income', via, income });
    if (via !== 'sync') {
      const from = income.length === 1 ? `${(income[0] as IncomeArrived).payee} came in` : `${income.length} payments came in`;
      await this.warnings.notify(
        {
          card: 'autoBudget',
          title:
            run.assigned > 0
              ? `Auto budget assigned ${formatMoney(run.assigned)}`
              : run.freed > 0
                ? `Auto budget put ${formatMoney(run.freed)} back in Ready to Assign`
                : 'Auto budget had nothing to assign',
          body: `${from}. Tap to see what it did and why.`,
          url: `/auto-budget?run=${run.id}`,
        },
        origin,
      );
    }
    return run;
  }

  /** The most recent runs, newest first: whether one is running, and how many set off by income you haven't seen. */
  async recent(): Promise<{ runs: AutoBudgetRunRecord[]; running: boolean; unseen: number }> {
    const [rows, seen] = await Promise.all([
      this.repository.recentAutoBudgetRuns(SHOWN_RUNS),
      this.repository.getSetting<string>(SEEN_KEY),
    ]);
    const now = this.now().getTime();
    const runs = rows.map((row): AutoBudgetRunRecord => {
      const stopped = row.finishedAt === null && now - new Date(row.startedAt).getTime() > RUN_TIMEOUT_MS;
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
    });
    return {
      runs,
      running: runs.some((run) => run.status === 'running'),
      // Runs you started yourself, you saw as they happened.
      unseen: runs.filter((run) => run.trigger.kind === 'income' && (seen === null || run.startedAt > seen)).length,
    };
  }

  /** Notes that you've seen the runs up to the one started at `startedAt`. */
  async markSeen(startedAt: string): Promise<void> {
    const seen = await this.repository.getSetting<string>(SEEN_KEY);
    if (seen === null || startedAt > seen) await this.repository.setSetting(SEEN_KEY, startedAt);
  }
}
