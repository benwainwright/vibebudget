import { autoBudget, toIsoDate, type AutoBudgetResult, type IsoDate } from '@budget/core';
import type { SyncResult } from './bank-service.ts';
import type { PotSync, PotSyncResult } from './pot-sync.ts';
import type { Repository } from './repository/index.ts';

export interface AutoBudgetRun extends AutoBudgetResult {
  /** What the pot sync did once everything was assigned. */
  pots: PotSyncResult | { error: string };
}

/** Runs auto budget against the saved budget and saves what it assigns. */
export class AutoBudgeter {
  constructor(
    private readonly repository: Repository,
    private readonly pots: PotSync,
    private readonly now: () => Date,
  ) {}

  async run(): Promise<AutoBudgetRun> {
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
    return { ...result, pots };
  }

  /** Runs auto budget after a sync that brought in income, if that's switched on. */
  async afterSync(results: readonly SyncResult[]): Promise<AutoBudgetRun | null> {
    if (!results.some((result) => result.income)) return null;
    if (!(await this.pots.settings()).autoBudgetOnIncome) return null;
    return this.run();
  }
}
