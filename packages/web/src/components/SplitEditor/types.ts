import type { Account, Split, Transaction } from '@budget/core';

export interface Properties {
  readonly transaction: Transaction;
  readonly transferAccounts: readonly Account[];
  readonly onSave: (splits: Split[]) => void;
  readonly onCancel: () => void;
}
