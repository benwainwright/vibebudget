import { useState } from 'react';
import type { DialogChoice } from '#src/components/TransactionDialog/TransactionDialog.tsx';
import { useQueryValues } from '#src/components/QueryInput/useQueryValues.ts';
import type { TransactionsPageProperties } from './TransactionsPage.tsx';
import { useRangePick } from '#src/lib/useRangePick.ts';
import { usePicked } from './usePicked.ts';
import { useRowContext } from './useRowContext.ts';
import { useShownAccount } from './useShownAccount.ts';
import { useTransactionList } from './useTransactionList.ts';
import { useTransactionNames } from './useTransactionNames.ts';
import { useTransactionSearch } from './useTransactionSearch.ts';

export function useTransactionsPage({ pot }: TransactionsPageProperties) {
  const shown = useShownAccount(pot);
  const search = useTransactionSearch();
  const known = useTransactionNames();
  const list = useTransactionList({ shown, list: search, known });
  const valuesFor = useQueryValues({ rows: list.rows });
  const [dialog, setDialog] = useState<DialogChoice>(null);
  const { picked, pick, pickNone } = usePicked();
  const onPick = useRangePick({ ids: list.shownRows.map(({ id }) => id), pick });
  const isBalanceShown = shown.accountId !== undefined && list.rowsSort === 'date';
  const context = useRowContext({ ...shown, known, list: search, picked, onPick, showBalance: isBalanceShown, onDialog: setDialog });
  return {
    ...search,
    ...list,
    shown,
    valuesFor,
    dialog,
    setDialog,
    pick,
    pickNone,
    context,
    selected: list.rows.filter((transaction) => picked.has(transaction.id)),
  };
}
