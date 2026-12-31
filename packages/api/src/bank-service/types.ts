import type { Pot } from '@budget/core';
import type { WebhookChanges } from '#src/monzo/provider.ts';

export interface IncomeArrived {
  date: string;
  payee: string;
  amount: number;
}

export interface SyncOptions {
  full?: boolean;
  onIncome?: (income: IncomeArrived[]) => void;
}

export interface SyncResult {
  accountId: string;
  imported: number;
  income?: IncomeArrived[];
  error?: string;
}

export type WebhookResult = { accountId: string; error?: string } & Partial<WebhookChanges>;

export type BankPot = Pot & { deleted: boolean };
