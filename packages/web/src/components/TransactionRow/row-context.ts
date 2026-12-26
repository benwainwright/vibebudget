import type { Account, Category, CategoryGroup, TransactionColumn } from '@budget/core';
import type { ListLayout } from '#src/components/TransactionTable/columns.ts';
import type { Picking } from '#src/lib/useRangePick.ts';
import type { MenuPlace, RowMenuItem } from '#src/components/RowMenu/useRowMenu.ts';
import type { TransactionActions } from './useTransactionActions.ts';
import type { DialogChoice } from '#src/components/TransactionDialog/TransactionDialog.tsx';

export interface RowContext {
  layout: ListLayout;
  columns: readonly TransactionColumn[];
  hasMouse: boolean;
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
  onMenu: (items: readonly RowMenuItem[], place: MenuPlace) => void;
  picked: ReadonlySet<string>;
  onPick: (id: string, picking: Picking) => void;
}
