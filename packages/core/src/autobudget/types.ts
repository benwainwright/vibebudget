import type { BudgetInput } from '../budget/index.ts';
import type { RecurringTransaction } from '../matching.ts';
import type { Minor } from '../money.ts';
import type { IsoDate, Month } from '../month.ts';
import type { TargetRule } from '../targets.ts';

export interface AutoBudgetInput {
  budget: BudgetInput;
  schedules: readonly RecurringTransaction[];
  /** Dates of the transactions each scheduled transaction has matched, by its id. */
  paid: ReadonlyMap<string, readonly IsoDate[]>;
  today: IsoDate;
  /** How many pay periods to plan at most. */
  maxPeriods?: number;
}

export interface AutoBudgetStep {
  month: Month;
  categoryId: string;
  /** Negative when it took money back out of the category. */
  amount: Minor;
  /** What the money is for, and what the category had before. */
  reason: AutoBudgetReason;
}

/**
 * Why auto budget gave a category money, or took it back:
 *
 * - `overfunded`: its target asks for `goal` in all and it had `had` towards
 *   it, so what it could spare went back to Ready to Assign. With no target
 *   (`rule` is null), its scheduled payments still to come need `goal`, which
 *   is nothing without any.
 * - `overspend`: it was overspent this month by `overspent`. With `ahead`, a
 *   month still to come had that much less than nothing in it, as more had been
 *   taken out of it there than it had.
 * - `payment`: a scheduled payment of `cost`, `name`, is due on `date`, and
 *   the category had only `had` (after the payments before it) to pay it with.
 * - `target`: the month's target asks for `goal` by now (by `date`, for one
 *   that comes round at least monthly) and the month had only `had` towards it.
 *   Snoozed, it asks for nothing, and only gets back what had been taken out
 *   of the category this month. With a `goal` of nothing, it got back what had
 *   been taken out of a month still to come.
 */
export type AutoBudgetReason =
  | { kind: 'overfunded'; rule: TargetRule | null; goal: Minor; had: Minor }
  | { kind: 'overspend'; overspent: Minor; ahead?: true }
  | { kind: 'payment'; name: string; date: IsoDate; cost: Minor; had: Minor }
  | { kind: 'target'; date?: IsoDate; rule: TargetRule; goal: Minor; had: Minor; snoozed?: true };

export interface AutoBudgetPeriod {
  start: IsoDate;
  end: IsoDate;
  /** The month whose targets the period fills. It also funds the ones due in the days it runs into the next. */
  month: Month;
}

export interface AutoBudgetResult {
  /** What to add to each category in each month; negative to take money back. */
  assignments: { month: Month; categoryId: string; amount: Minor }[];
  steps: AutoBudgetStep[];
  periods: AutoBudgetPeriod[];
  /** The money taken back from overfunded categories. */
  freed: Minor;
  /** The money there was to share out, counting what was taken back and what covering overspending moves into this month. */
  available: Minor;
  /** The money assigned. */
  assigned: Minor;
  /** Ready to Assign that is left. */
  left: Minor;
}
