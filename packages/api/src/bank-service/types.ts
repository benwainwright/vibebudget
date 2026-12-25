import type { Pot } from '@budget/core';
import type { WebhookChanges } from '../monzo/provider.ts';

export interface SyncOptions {
  /**
   * Looks back over the last few weeks for transactions the bank listed late.
   * Otherwise it's quick: only what's new, and what was pending. An account's
   * first sync and one that finds a new pot always go back.
   */
  full?: boolean;
}

/** Money that came in, as a sync found it. */
export interface IncomeArrived {
  date: string;
  payee: string;
  amount: number;
}

export interface SyncResult {
  accountId: string;
  imported: number;
  /** The new transactions that are income: categorised as income, or matched to your salary. Left out when none. */
  income?: IncomeArrived[];
  error?: string;
}

/** What asking Monzo to send an account's transactions came to. */
export type WebhookResult = { accountId: string; error?: string } & Partial<WebhookChanges>;

/** A pot at the bank, which it may have deleted. */
export type BankPot = Pot & { deleted: boolean };
