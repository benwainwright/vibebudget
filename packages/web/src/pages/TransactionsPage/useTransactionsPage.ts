import { useState } from 'react';
import type { DialogChoice } from '../../components/TransactionDialog/TransactionDialog.tsx';
import { useQueryValues } from '../../components/QueryInput/useQueryValues.ts';
import type { TransactionsPageProperties } from './TransactionsPage.tsx';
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
  const isBalanceShown = shown.accountId !== undefined && search.sort === 'date';
  const context = useRowContext({ ...shown, known, list: search, picked, pick, showBalance: isBalanceShown, onDialog: setDialog });
  return {
    ...search,
    ...list,
    account: shown.account,
    valuesFor,
    dialog,
    setDialog,
    pick,
    pickNone,
    context,
    selected: list.rows.filter((transaction) => picked.has(transaction.id)),
  };
}
