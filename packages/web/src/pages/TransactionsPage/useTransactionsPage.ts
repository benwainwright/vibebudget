import { useState } from 'react';
import { useQueryValues } from '#src/components/QueryInput/useQueryValues.ts';
import type { DialogChoice } from '#src/components/TransactionDialog/TransactionDialog.tsx';
import { useRowMenu } from '#src/components/RowMenu/useRowMenu.ts';
import { useColumnChoice } from '#src/components/TransactionTable/useColumnChoice.ts';
import { useListLayout } from '#src/components/TransactionTable/useListLayout.ts';
import { useHasMouse } from '#src/lib/useHasMouse.ts';
import { useRangePick } from '#src/lib/useRangePick.ts';
import { usePicked } from './usePicked.ts';
import { useRowContext } from './useRowContext.ts';
import { useShownAccount } from './useShownAccount.ts';
import { useTransactionList } from './useTransactionList.ts';
import { useTransactionNames } from './useTransactionNames.ts';
import { useTransactionSearch } from './useTransactionSearch.ts';

export function useTransactionsPage(pot: string | undefined) {
  const shown = useShownAccount(pot);
  const search = useTransactionSearch();
  const known = useTransactionNames();
  const list = useTransactionList({ shown, list: search, known });
  const valuesFor = useQueryValues({ rows: list.rows });
  const [dialog, setDialog] = useState<DialogChoice>(null);
  const { menu, openMenu, closeMenu } = useRowMenu();
  const { picked, pick, pickNone } = usePicked();
  const columnChoice = useColumnChoice();
  const context = useRowContext({
    ...shown,
    known,
    list: search,
    picked,
    onPick: useRangePick({ ids: list.shownRows.map(({ id }) => id), pick }),
    layout: useListLayout(),
    hasMouse: useHasMouse(),
    hidden: columnChoice.hidden,
    hasBalance: shown.accountId !== undefined && list.rowsSort === 'date',
    onDialog: setDialog,
    onMenu: openMenu,
  });
  const selected = list.rows.filter((transaction) => picked.has(transaction.id));
  return { ...search, ...list, shown, valuesFor, dialog, setDialog, menu, closeMenu, pick, pickNone, columnChoice, context, selected };
}
