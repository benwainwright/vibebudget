import type { AutoBudgetInput, AutoBudgetPeriod, AutoBudgetResult, AutoBudgetStep, Minor, Month } from '@budget/core';
import type { IncomeArrived } from '#src/bank-service/types.ts';
import type { PotSyncResult } from '#src/pot-sync/types.ts';

export interface AutoBudgetRun extends AutoBudgetResult {
  id: string;
  pots: PotSyncResult | { error: string };
}

export type SyncSource = 'webhook' | 'sync' | 'quick sync' | 'daily sync';

export interface OverfundedCategory {
  name: string;
  amount: Minor;
}

export type AutoBudgetTrigger =
  | { kind: 'manual' }
  | { kind: 'income'; via: SyncSource; income: IncomeArrived[] }
  | { kind: 'overfunded'; via: SyncSource; categories: OverfundedCategory[] }
  | { kind: 'month'; month: Month };

export type BeforeSync = Pick<AutoBudgetInput['budget'], 'transactions'> & Pick<AutoBudgetInput, 'paid'>;

export interface PotMove {
  name: string;
  amount: Minor;
  error: string | null;
}

export interface AutoBudgetOutcome {
  putBack?: Minor;
  available: Minor;
  assigned: Minor;
  left: Minor;
  periods: AutoBudgetPeriod[];
  steps: (AutoBudgetStep & { categoryName: string })[];
  pots: { moves: PotMove[]; error: string | null } | null;
}

export interface AutoBudgetRunRecord {
  id: string;
  trigger: AutoBudgetTrigger;
  status: 'running' | 'done' | 'failed';
  startedAt: string;
  finishedAt: string | null;
  outcome: AutoBudgetOutcome | null;
  error: string | null;
}
