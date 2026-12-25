import type { AutoBudgetInput, AutoBudgetPeriod, AutoBudgetResult, AutoBudgetStep, Minor } from '@budget/core';
import type { IncomeArrived } from '../bank-service/index.ts';
import type { PotSyncResult } from '../pot-sync/index.ts';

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
