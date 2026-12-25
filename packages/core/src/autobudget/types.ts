import type { BudgetInput } from '../budget/types.ts';
import type { RecurringTransaction } from '../matching.ts';
import type { Minor } from '../money.ts';
import type { IsoDate, Month } from '../month.ts';
import type { TargetRule } from '../targets.ts';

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
  | { kind: 'target'; date?: IsoDate; rule: TargetRule; goal: Minor; had: Minor; snoozed?: true };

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
