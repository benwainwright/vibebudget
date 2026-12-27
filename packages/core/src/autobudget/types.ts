import type { BudgetInput } from '#src/budget/types.ts';
import type { RecurringTransaction } from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import type { IsoDate, Month } from '#src/month.ts';
import type { TargetRule } from '#src/targets.ts';

export interface AutoBudgetInput {
  budget: BudgetInput;
  schedules: readonly RecurringTransaction[];
  paid: ReadonlyMap<string, readonly IsoDate[]>;
  today: IsoDate;
  maxPeriods?: number;
}

export interface AutoBudgetStep {
  month: Month;
  categoryId: string;
  amount: Minor;
  reason: AutoBudgetReason;
}

export type AutoBudgetReason =
  | { kind: 'overfunded'; rule: TargetRule | null; goal: Minor; had: Minor }
  | { kind: 'overspend'; overspent: Minor; ahead?: true }
  | { kind: 'payment'; name: string; date: IsoDate; cost: Minor; had: Minor }
  | {
      kind: 'target';
      date?: IsoDate;
      rule: TargetRule;
      goal: Minor;
      had: Minor;
      snoozed?: true;
      givenUp?: Minor;
    };

export interface AutoBudgetPeriod {
  start: IsoDate;
  end: IsoDate;
  month: Month;
}

export interface AutoBudgetResult {
  assignments: { month: Month; categoryId: string; amount: Minor }[];
  steps: AutoBudgetStep[];
  periods: AutoBudgetPeriod[];
  freed: Minor;
  available: Minor;
  assigned: Minor;
  left: Minor;
}
