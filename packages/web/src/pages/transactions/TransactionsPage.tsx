import {
  INCOME_CATEGORY_ID,
  isQueryMatch,
  parseQuery,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  withOrder,
  type PendingTransaction,
  type QueryNames,
  type TransactionSort,
} from '@budget/core';
import { PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Flex, Grid, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { MoreRows, useDrawnRows } from '../../components/MoreRows.tsx';
import { QueryInput } from '../../components/QueryInput.tsx';
import { usePanelState } from '../../components/SlideIn.tsx';
import { useAccounts, useCategories, usePayees, usePending, useRecurring, useTags, useTransactions } from '../../queries.ts';
import { useQueryValues } from '../../queryValues.ts';
import { clause } from '../../searchLink.ts';
import { Muted, PageHeader, SwitchField } from '../../ui.tsx';
import { listOrder, orderedBy } from './order.ts';
import { BulkActions } from './BulkEdit.tsx';
import { PendingRow, TransactionRow, TransfersRow, type RowContext } from './rows.tsx';
import { TransactionDialog, type DialogChoice } from './TransactionDialog.tsx';
import { TransactionTable } from './TransactionTable.tsx';
import { collapseTransfers, entryTransactions, useCollapseTransfers, type Entry } from './transferGroups.ts';
import { useTransactionActions } from './useTransactionActions.ts';

const ALL_ACCOUNTS = 'all';

export function TransactionsPage({ pot }: { pot?: string } = {}) {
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

  const collapseSwitch = canCollapse && <SwitchField label="Collapse transfers" checked={collapse} onChange={setCollapse} />;

  return (
    <Flex vertical gap={16}>
      {pot && collapseSwitch}
      {!pot && (
        <PageHeader
          title={account ? account.name : 'All transactions'}
          extra={
            <Flex gap={16} align="center">
              {collapseSwitch}
              {screens.md !== false && accounts.data && accounts.data.length > 0 && (
                <Button
                  type="primary"
                  icon={<PlusOutlined aria-hidden />}
                  onClick={() => navigate(account ? `/add?account=${account.id}` : '/add', { state: panel })}
                >
                  Add transaction
                </Button>
              )}
            </Flex>
          }
        />
      )}
      <QueryInput
        value={queryText}
        onSearch={(query) => {
          search(query, true);
        }}
        valuesFor={valuesFor}
      />
      {pendingRows.length > 0 && (
        <Muted small>
          Pending card payments aren’t in the account’s balance or the budget until the bank settles them, usually within a few days. A
          category you choose for one is kept for when it settles.
        </Muted>
      )}
      {transactions.error && <Alert type="error" title={transactions.error.message} />}

      <TransactionTable
        showAccount={!accountId}
        showBalance={isShowBalance}
        sort={sort}
        order={order}
        onSort={sortBy}
        pickAll={
          <Checkbox
            aria-label="Choose all shown"
            checked={isAllShownPicked}
            indeterminate={selected.length > 0 && !isAllShownPicked}
            disabled={shownRows.length === 0}
            onChange={(event) => {
              pick(
                shownRows.map((transaction) => transaction.id),
                event.target.checked,
              );
            }}
          />
        }
      >
        {pendingRows.map(({ payment, balance }) => (
          <PendingRow key={`pending-${payment.importId}`} payment={payment} balance={balance} context={context} />
        ))}
        {shownEntries.map((entry) =>
          entry.kind === 'transaction' ? (
            <TransactionRow key={entry.transaction.id} transaction={entry.transaction} context={context} />
          ) : (
            <TransfersRow
              key={`transfers-${entry.date}`}
              date={entry.date}
              transfers={entry.transfers}
              open={openDays.has(entry.date)}
              onToggle={() => {
                toggleDay(entry.date);
              }}
              context={context}
            />
          ),
        )}
      </TransactionTable>
      <BulkActions
        selected={selected}
        groups={context.groups}
        categories={categoryList}
        accounts={accounts.data ?? []}
        knownTags={(tags.data ?? []).map((item) => item.tag)}
        onClear={() => {
          setPicked(new Set());
        }}
      />
      {transactions.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      <MoreRows
        more={drawn < entries.length || transactions.hasNextPage}
        loading={transactions.isFetchingNextPage}
        onMore={() => {
          drawn < entries.length ? showMore() : void transactions.fetchNextPage();
        }}
      />
      {transactions.data && rows.length === 0 && (
        <Muted>{pot ? 'No money has moved in or out of this pot yet.' : 'No transactions.'}</Muted>
      )}

      <TransactionDialog
        onDialog={setDialog}
        dialog={dialog}
        accounts={accounts.data}
        groups={context.groups}
        categories={categoryList}
        onSplit={actions.split}
        onClose={() => {
          setDialog(null);
        }}
      />
    </Flex>
  );
}
