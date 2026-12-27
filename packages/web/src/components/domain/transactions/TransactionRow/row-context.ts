import type { Account, Category, TransactionColumn } from '@budget/core';
import type { ListLayout } from '#src/components/domain/transactions/TransactionTable/columns.ts';
import type { Picking } from '#src/lib/useRangePick.ts';
import type { MenuPlace, RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { TransactionActions } from './useTransactionActions.ts';
import type { DialogChoice } from '#src/components/domain/transactions/TransactionDialog/TransactionDialog.tsx';

export interface RowContext {
  layout: ListLayout;
  columns: readonly TransactionColumn[];
  hasMouse: boolean;
  accounts: Account[] | undefined;
  accountName: ReadonlyMap<string, string>;
  scheduleName: ReadonlyMap<string, string>;
  categories: Category[];
  actions: TransactionActions;
  onTag: (tag: string) => void;
  onPayeeTag: (tag: string) => void;
  payees: ReadonlyMap<string, readonly string[]>;
  onPayee: (payee: string) => void;
  openPayee: (payee: string) => void;
  tagging: string | null;
  onTagPayee: (payee: string | null) => void;
  onDialog: (dialog: DialogChoice) => void;
  onMenu: (items: readonly RowMenuItem[], place: MenuPlace) => void;
  picked: ReadonlySet<string>;
  onPick: (id: string, picking: Picking) => void;
}
