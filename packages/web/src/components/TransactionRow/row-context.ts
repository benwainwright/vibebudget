import type { Picking } from '#src/lib/useRangePick.ts';
import type { Account, CategoryGroup, Category } from '@budget/core';
import type { TransactionActions } from './useTransactionActions.ts';
import type { DialogChoice } from '#src/components/TransactionDialog/TransactionDialog.tsx';

export interface RowContext {
  showAccount: boolean;
  showBalance: boolean;
  accounts: Account[] | undefined;
  accountName: ReadonlyMap<string, string>;
  scheduleName: ReadonlyMap<string, string>;
  groups: CategoryGroup[];
  categories: Category[];
  actions: TransactionActions;
  onTag: (tag: string) => void;
  payees: ReadonlyMap<string, unknown>;
  onPayee: (payee: string) => void;
  onDialog: (dialog: DialogChoice) => void;
  picked: ReadonlySet<string>;
  onPick: (id: string, picking: Picking) => void;
}
