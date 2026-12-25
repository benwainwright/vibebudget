import { useSearchParams, useNavigate } from 'react-router';
import { usePanelState } from '../../components/SlideIn/usePanelRoute.ts';
import { Grid } from 'antd';
import { useAccounts, useTags, useCategories, useRecurring, usePayees, usePending, useTransactions } from '../../queries/use-queries.ts';
import { useEffect, useState } from 'react';
import { listOrder, orderedBy } from '../../components/TransactionTable/list-order.ts';
import { useQueryValues } from '../../components/QueryInput/useQueryValues.ts';
import { useTransactionActions } from '../../components/TransactionRow/useTransactionActions.ts';
import { type DialogChoice } from '../../components/TransactionDialog/TransactionDialog.tsx';
import { useDrawnRows } from '../../components/MoreRows/useDrawnRows.ts';
import { useCollapseTransfers } from '../../components/TransfersRow/useCollapseTransfers.ts';
import {
  type TransactionSort,
  type QueryNames,
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  SPLIT_CATEGORY_ID,
  withOrder,
  parseQuery,
  type PendingTransaction,
  isQueryMatch,
} from '@budget/core';
import { type RowContext } from '../../components/TransactionRow/row-context.ts';
import { clause } from '../../lib/search-link.ts';
import { type Entry, collapseTransfers, entryTransactions } from '../../components/TransfersRow/transfer-groups.ts';
import { type TransactionsPageProperties } from './TransactionsPage.tsx';

const ALL_ACCOUNTS = 'all';

export function useTransactionsPage({ pot }: TransactionsPageProperties) {
  const [parameters, setParameters] = useSearchParams();
  const navigate = useNavigate();
  const panel = usePanelState();
  const screens = Grid.useBreakpoint();
  const accounts = useAccounts();
  const isNarrowed = parameters.has('accountId') || parameters.has('q');
  const firstAccount =
    pot || isNarrowed ? undefined : accounts.data?.find((account) => !account.closed && !account.hidden && !account.pot)?.id;
  const chosenAccount = parameters.get('accountId');
  const accountId = pot ?? (chosenAccount === ALL_ACCOUNTS ? undefined : (chosenAccount ?? firstAccount));
  useEffect(() => {
    if (!firstAccount) return;
    const next = new URLSearchParams(parameters);
    next.set('accountId', firstAccount);
    setParameters(next, { replace: true });
  }, [firstAccount, parameters, setParameters]);
  const queryText = parameters.get('q') ?? '';
  const { sort, order } = listOrder({ q: queryText, sortParam: parameters.get('sort'), orderParam: parameters.get('order') });
  const tags = useTags();
  const categories = useCategories();
  const recurring = useRecurring();
  const payees = usePayees();
  const pending = usePending(accountId);
  const transactions = useTransactions({ accountId, q: queryText, sort, order }, Boolean(pot || isNarrowed || !accounts.isPending));
  const rows = transactions.data?.pages.flatMap((page) => page.items) ?? [];
  const valuesFor = useQueryValues(rows);
  const actions = useTransactionActions();
  const [dialog, setDialog] = useState<DialogChoice>(null);
  const { drawn, showMore } = useDrawnRows();
  const [collapse, setCollapse] = useCollapseTransfers();
  const [openDays, setOpenDays] = useState<ReadonlySet<string>>(new Set());
  const toggleDay = (date: string) => {
    setOpenDays((current) => {
      const next = new Set(current);
      if (!next.delete(date)) next.add(date);
      return next;
    });
  };
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const pick = (ids: string[], isOn: boolean) => {
    setPicked((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (isOn) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };
  const search = (query: string, shouldReplace = false) => {
    const next = new URLSearchParams(parameters);
    if (query) next.set('q', query);
    else next.delete('q');
    setParameters(next, { replace: shouldReplace });
  };
  const sortBy = (column: TransactionSort) => {
    const next = new URLSearchParams(parameters);
    next.delete('sort');
    next.delete('order');
    const query = orderedBy({ q: queryText, column, current: { sort, order } });
    if (query) next.set('q', query);
    else next.delete('q');
    setParameters(next);
  };
  const categoryList = categories.data?.categories ?? [];
  const scheduleName = new Map(recurring.data?.map((series) => [series.id, series.name]));
  const payeeTags = new Map(payees.data?.map((payee) => [payee.name, payee.tags]));
  const names: QueryNames = {
    accounts: new Map(accounts.data?.map((account) => [account.id, account.name])),
    categories: new Map([
      [INCOME_CATEGORY_ID, 'Ready to Assign'],
      [TRANSFER_CATEGORY_ID, 'Transfer'],
      [SPLIT_CATEGORY_ID, 'Split'],
      ...categoryList.map((category) => [category.id, category.name] as const),
    ]),
    schedules: scheduleName,
    payeeTags,
  };
  const isShowBalance = accountId !== undefined && sort === 'date';
  const context: RowContext = {
    showAccount: !accountId,
    showBalance: isShowBalance,
    accounts: accounts.data,
    accountName: names.accounts,
    scheduleName,
    groups: categories.data?.groups ?? [],
    categories: categoryList,
    actions,
    onTag: (name) => {
      search(clause('tag', name));
    },
    payees: payeeTags,
    onPayee: (name) => {
      const query = clause('payee', name);
      if (query !== queryText.trim()) search(query);
    },
    onDialog: setDialog,
    picked,
    onPick: (id, on) => {
      pick([id], on);
    },
  };
  const canCollapse = sort === 'date' && withOrder(queryText, null).trim() === '';
  const entries: Entry[] =
    canCollapse && collapse ? collapseTransfers(rows) : rows.map((transaction) => ({ kind: 'transaction', transaction }));
  const shownEntries = entries.slice(0, drawn);
  const shownRows = shownEntries.flatMap((entry) => entryTransactions(entry));
  const selected = rows.filter((transaction) => picked.has(transaction.id));
  const isAllShownPicked = shownRows.length > 0 && shownRows.every((transaction) => picked.has(transaction.id));
  const parsed = parseQuery(queryText);
  const isSearched = (payment: PendingTransaction) =>
    !parsed.ok || isQueryMatch({ query: parsed.query, item: { ...payment, pending: true }, names });
  const isShowPending = sort === 'date' && order === 'desc';
  const account = accounts.data?.find((candidate) => candidate.id === accountId);
  const settled = account?.balance;
  const pendingRows = isShowPending
    ? (pending.data ?? [])
        .map((payment, index, list) => ({
          payment,
          balance: settled === undefined ? undefined : list.slice(index).reduce((total, item) => total + item.amount, settled),
        }))
        .filter(({ payment }) => isSearched(payment))
    : [];
  return {
    navigate,
    panel,
    screens,
    accounts,
    accountId,
    queryText,
    sort,
    order,
    tags,
    transactions,
    rows,
    valuesFor,
    actions,
    dialog,
    setDialog,
    drawn,
    showMore,
    collapse,
    setCollapse,
    openDays,
    toggleDay,
    setPicked,
    pick,
    search,
    sortBy,
    categoryList,
    isShowBalance,
    context,
    canCollapse,
    entries,
    shownEntries,
    shownRows,
    selected,
    isAllShownPicked,
    account,
    pendingRows,
  };
}
