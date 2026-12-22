import {
  INCOME_CATEGORY_ID,
  matchesQuery,
  parseQuery,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type PendingTransaction,
  type QueryNames,
  type TransactionSort,
} from '@budget/core';
import { PlusOutlined, TagOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Flex, Spin, Switch } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { MoreRows, useDrawnRows } from '../../components/MoreRows.tsx';
import { QueryInput } from '../../components/QueryInput.tsx';
import { usePanelState } from '../../components/SlideIn.tsx';
import { useAccounts, useCategories, usePayees, usePending, useRecurring, useTags, useTransactions } from '../../queries.ts';
import { useQueryValues } from '../../queryValues.ts';
import { clause } from '../../searchLink.ts';
import { Muted, PageHeader, SelectField } from '../../ui.tsx';
import { listOrder, orderedBy } from './order.ts';
import { BulkActions } from './BulkEdit.tsx';
import { PendingRow, TransactionRow, type RowContext } from './rows.tsx';
import { TransactionDialog, type DialogChoice } from './TransactionDialog.tsx';
import { TransactionTable } from './TransactionTable.tsx';
import { useTransactionActions } from './useTransactionActions.ts';

/** How many transactions to draw at a time. */

/** The account filter's value for every account, as no account shows the first. */
const ALL_ACCOUNTS = 'all';

/**
 * Every transaction, or one account's. Given a pot's account, that pot's,
 * without the page's heading and account controls, for the pot's own page.
 */
export function TransactionsPage({ pot }: { pot?: string } = {}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const panel = usePanelState();
  const accounts = useAccounts();
  // With nothing else to narrow it, the list opens on the first account in the sidebar.
  const narrowed = ['accountId', 'uncategorised', 'tag', 'q'].some((key) => params.has(key));
  const firstAccount =
    pot || narrowed ? undefined : accounts.data?.find((account) => !account.closed && !account.hidden && !account.pot)?.id;
  const chosenAccount = params.get('accountId');
  const accountId = pot ?? (chosenAccount === ALL_ACCOUNTS ? undefined : (chosenAccount ?? firstAccount));
  useEffect(() => {
    if (!firstAccount) return;
    const next = new URLSearchParams(params);
    next.set('accountId', firstAccount);
    setParams(next, { replace: true });
  }, [firstAccount, params, setParams]);
  const uncategorised = params.get('uncategorised') === 'true';
  const tag = params.get('tag') ?? undefined;
  const q = params.get('q') ?? '';
  const { sort, order } = listOrder(q, params.get('sort'), params.get('order'));

  const tags = useTags();
  const categories = useCategories();
  const recurring = useRecurring();
  const payees = usePayees();
  const pending = usePending(accountId);
  const transactions = useTransactions(
    { accountId, uncategorised, tag, q, sort, order },
    // Waits to know the first account rather than fetching every account's first.
    Boolean(pot || narrowed || !accounts.isPending),
  );
  const rows = transactions.data?.pages.flatMap((page) => page.items) ?? [];
  const valuesFor = useQueryValues(rows);
  const actions = useTransactionActions();
  const [dialog, setDialog] = useState<DialogChoice>(null);
  const { drawn, showMore } = useDrawnRows();
  // Transactions ticked to change together. Only those still listed count.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const pick = (ids: string[], on: boolean) =>
    setPicked((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const setFilter = (key: string, value: string | null, replace = false) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace });
  };
  const sortBy = (column: TransactionSort) => {
    const next = new URLSearchParams(params);
    next.delete('sort');
    next.delete('order');
    const query = orderedBy(q, column, { sort, order });
    if (query) next.set('q', query);
    else next.delete('q');
    setParams(next);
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
  // A running balance only makes sense for one account, in date order.
  const showBalance = accountId !== undefined && sort === 'date';
  const context: RowContext = {
    showAccount: !accountId,
    showBalance,
    accounts: accounts.data,
    accountName: names.accounts,
    scheduleName,
    groups: categories.data?.groups ?? [],
    categories: categoryList,
    actions,
    tag,
    onTag: (name) => setFilter('q', clause('tag', name)),
    payees: payeeTags,
    onPayee: (name) => {
      const query = clause('payee', name);
      // Pressing a row already filtered to its payee changes nothing, so adds nothing to go back through.
      if (query !== q.trim()) setFilter('q', query);
    },
    onDialog: setDialog,
    picked,
    onPick: (id, on) => pick([id], on),
  };
  const shownRows = rows.slice(0, drawn);
  const selected = rows.filter((transaction) => picked.has(transaction.id));
  const allShownPicked = shownRows.length > 0 && shownRows.every((transaction) => picked.has(transaction.id));

  // Pending payments go above the rest, so they only show in the usual order, and are never in a pot.
  // A search picks them out too, as payments that aren't settled.
  const parsed = parseQuery(q);
  const searched = (payment: PendingTransaction) => !parsed.ok || matchesQuery(parsed.query, { ...payment, pending: true }, names);
  const showPending = sort === 'date' && order === 'desc' && !uncategorised && !tag && !pot;
  const account = accounts.data?.find((candidate) => candidate.id === accountId);
  // They carry the running balance on from the account's, oldest first. The newest row listed
  // may not be its newest transaction, as when searching.
  const settled = account?.balance;
  const pendingRows = showPending
    ? (pending.data ?? [])
        .map((payment, index, list) => ({
          payment,
          balance: settled === undefined ? undefined : list.slice(index).reduce((total, item) => total + item.amount, settled),
        }))
        .filter(({ payment }) => searched(payment))
    : [];

  return (
    <Flex vertical gap={16}>
      {!pot && (
        <PageHeader
          title={account ? account.name : 'All transactions'}
          extra={
            // Transactions are added in a panel over this page, the one the round button opens on a phone.
            accounts.data &&
            accounts.data.length > 0 && (
              <Button
                type="primary"
                icon={<PlusOutlined aria-hidden />}
                onClick={() => navigate(account ? `/add?account=${account.id}` : '/add', { state: panel })}
              >
                Add transaction
              </Button>
            )
          }
        />
      )}
      {tag && (
        <Alert
          type="info"
          showIcon
          icon={<TagOutlined aria-hidden />}
          title={
            <>
              Showing transactions tagged “{tag}”.{' '}
              <Button type="link" size="small" onClick={() => setFilter('tag', null)}>
                Show all tags
              </Button>
            </>
          }
        />
      )}
      <QueryInput value={q} onSearch={(query) => setFilter('q', query || null, true)} valuesFor={valuesFor} />
      <Flex className="tx-filters" align="flex-end" gap={12} wrap>
        {!pot && (
          <SelectField
            label="Account"
            options={[
              { value: ALL_ACCOUNTS, label: 'All accounts' },
              ...(accounts.data ?? []).map((candidate) => ({ value: candidate.id, label: candidate.name })),
            ]}
            value={accountId ?? ALL_ACCOUNTS}
            onChange={(value) => setFilter('accountId', value)}
            width={260}
          />
        )}
        <SelectField
          label="Tag"
          placeholder={tags.data?.length ? 'Any tag' : 'No tags yet'}
          options={(tags.data ?? []).map((item) => ({ value: item.tag, label: `${item.tag} (${item.count})` }))}
          value={tag ?? null}
          onChange={(value) => setFilter('tag', value)}
          showSearch
          allowClear
          width={220}
        />
        <Flex gap={8} align="center" style={{ paddingBottom: 6 }}>
          <Switch
            id="only-uncategorised"
            checked={uncategorised}
            onChange={(checked) => setFilter('uncategorised', checked ? 'true' : null)}
          />
          <label htmlFor="only-uncategorised">Only uncategorised</label>
        </Flex>
      </Flex>

      {pendingRows.length > 0 && (
        <Muted small>
          Pending card payments aren’t in the account’s balance or the budget until the bank settles them, usually within a few days. A
          category you choose for one is kept for when it settles.
        </Muted>
      )}
      {transactions.error && <Alert type="error" title={transactions.error.message} />}

      <TransactionTable
        showAccount={!accountId}
        showBalance={showBalance}
        sort={sort}
        order={order}
        onSort={sortBy}
        pickAll={
          <Checkbox
            aria-label="Choose all shown"
            checked={allShownPicked}
            indeterminate={selected.length > 0 && !allShownPicked}
            disabled={shownRows.length === 0}
            onChange={(event) =>
              pick(
                shownRows.map((transaction) => transaction.id),
                event.target.checked,
              )
            }
          />
        }
      >
        {pendingRows.map(({ payment, balance }) => (
          <PendingRow key={`pending-${payment.importId}`} payment={payment} balance={balance} context={context} />
        ))}
        {shownRows.map((transaction) => (
          <TransactionRow key={transaction.id} transaction={transaction} context={context} />
        ))}
      </TransactionTable>
      {/* After the table, so it stays at the bottom of the screen while scrolling it. */}
      <BulkActions
        selected={selected}
        groups={context.groups}
        categories={categoryList}
        accounts={accounts.data ?? []}
        knownTags={(tags.data ?? []).map((item) => item.tag)}
        onClear={() => setPicked(new Set())}
      />
      {transactions.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      {/* Rows already loaded first, then the next page from the server. */}
      <MoreRows
        more={drawn < rows.length || transactions.hasNextPage}
        loading={transactions.isFetchingNextPage}
        onMore={() => (drawn < rows.length ? showMore() : void transactions.fetchNextPage())}
      />
      {transactions.data && rows.length === 0 && (
        <Muted>{pot ? 'No money has moved in or out of this pot yet.' : 'No transactions.'}</Muted>
      )}

      <TransactionDialog
        dialog={dialog}
        accounts={accounts.data}
        groups={context.groups}
        categories={categoryList}
        onSplit={actions.split}
        onClose={() => setDialog(null)}
      />
    </Flex>
  );
}
