import type { Account, Category, CategoryGroup, Split, Transaction } from '@budget/core';

export interface Line {
  choice: string | null;
  amount: string;
  payee: string;
}

export interface Properties {
  readonly transaction: Transaction;
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
  readonly transferAccounts: Account[];
  readonly onSave: (splits: Split[]) => void;
  readonly onCancel: () => void;
}
