import type { Account, Transaction } from '@budget/core';

export interface Part {
  categoryId: string | null;
  amount: string;
  payee: string;
}

export interface Pairing {
  readonly typed: Transaction;
  readonly bank: Transaction;
}

export interface HandEntryFormProperties {
  readonly accounts: Account[];
  readonly onDone: () => void;
  readonly pairing?: Pairing | undefined;
}
