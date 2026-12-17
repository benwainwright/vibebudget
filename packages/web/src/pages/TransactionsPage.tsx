import {
  SPLIT_CATEGORY_ID,
  TRANSACTION_SORTS,
  formatMonth,
  isMonth,
  toIsoDate,
  type QueryField,
  type Account,
  type PendingTransaction,
  type SortOrder,
  type Split,
  type Transaction,
  type TransactionSort,
} from '@budget/core';
import {
  AppstoreOutlined,
  CalendarOutlined,
  CaretDownOutlined,
  CaretUpOutlined,
  EditOutlined,
  FilterOutlined,
  MoreOutlined,
  PlusOutlined,
  RetweetOutlined,
  ScheduleOutlined,
  SplitCellsOutlined,
  TagOutlined,
} from '@ant-design/icons';
import { Alert, Button, Dropdown, Flex, Input, Modal, Spin, Switch, Tag, Typography, type MenuProps } from 'antd';
import { cloneElement, startTransition, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { adjustBalance, updateList, updateTransactions } from '../cache.ts';
import { fromChoice, LazyCategorySelect, toChoice } from '../components/CategorySelect.tsx';
import { DeleteButton } from '../components/DeleteButton.tsx';
import { EditTransactionForm } from '../components/EditTransactionForm.tsx';
import { SplitEditor } from '../components/SplitEditor.tsx';
import { categoryName } from '../conditions.ts';
import { ruleFrom, scheduleFrom } from '../fromTransaction.ts';
import { RecurringForm } from './RecurringPage.tsx';
import { RuleForm } from './RulesPage.tsx';
import { formatDate } from '../format.ts';
import { useAccounts, useCategories, useOptimistic, usePayees, usePending, useRecurring, useTags, useTransactions } from '../queries.ts';
import { QueryInput } from '../components/QueryInput.tsx';
import { Amount, Muted, PageHeader, PlainButton, SelectField } from '../ui.tsx';

/** Accounts a transaction in one account can be a transfer to or from. */
export const transferTargets = (accounts: Account[] | undefined, accountId: string | null) =>
  (accounts ?? []).filter((account) => account.id !== accountId && !account.closed);

/**
 * Shows more as you near the end of the list: rows already loaded first,
 * then the next page from the server. The list only grows while its end is
 * within a screen or so of what you can see, never on its own.
 */
function MoreRows({
  transactions,
  hiddenRows,
  onShowMore,
}: {
  transactions: ReturnType<typeof useTransactions>;
  hiddenRows: boolean;
  onShowMore: () => void;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = transactions;
  const more = hiddenRows || hasNextPage;
  const next = () => (hiddenRows ? onShowMore() : void fetchNextPage());

  // Watched afresh after each addition, so it stops once the end is out of reach.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !more || isFetchingNextPage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) next();
      },
      { rootMargin: '600px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  });

  if (!more) return null;
  return (
    <Flex justify="center" ref={sentinel}>
      <Button loading={isFetchingNextPage} onClick={next}>
        Load more
      </Button>
    </Flex>
  );
}

const DIALOG_TITLES = {
  split: 'Split across categories',
  rule: 'Create a rule',
  schedule: 'Schedule this',
  edit: 'Edit transaction',
} as const;

/** What deleting a transaction also does, so you know before you confirm. */
export function deleteWarning(transaction: Transaction, accounts: Account[] | undefined): string {
  const name = transaction.payee || 'this transaction';
  const other = accounts?.find((account) => account.id === transaction.transferAccountId)?.name;
  const parts = [`Delete ${name}?`];
  if (other) parts.push(`Its other side in ${other} goes too, or needs a category if it came from the bank.`);
  if (transaction.source === 'bank') parts.push('It won’t be imported again, so this account’s balance will no longer match the bank’s.');
  return parts.join(' ');
}

/** The way a column sorts when you first choose it: dates newest first, everything else A to Z or smallest first. */
const FIRST_ORDER: Record<TransactionSort, SortOrder> = { date: 'desc', account: 'asc', payee: 'asc', category: 'asc', amount: 'asc' };

const isSort = (value: string | null): value is TransactionSort => TRANSACTION_SORTS.includes(value as TransactionSort);

interface SortableProps {
  column: TransactionSort;
  label: string;
  sort: TransactionSort;
  order: SortOrder;
  onSort: (column: TransactionSort) => void;
  align?: 'right';
}

/** A column heading that sorts by its column, and the other way when pressed again. */
function Sortable({ column, label, sort, order, onSort, align }: SortableProps) {
  const active = column === sort;
  return (
    <PlainButton
      onClick={() => onSort(column)}
      aria-label={`Sort by ${label.toLowerCase()}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontWeight: 'inherit',
        ...(align === 'right' ? { width: '100%', justifyContent: 'flex-end' } : {}),
      }}
    >
      {label}
      <span style={{ display: 'inline-flex', flexDirection: 'column', fontSize: 10, lineHeight: 0.8 }}>
        <CaretUpOutlined aria-hidden style={{ opacity: active && order === 'asc' ? 1 : 0.3 }} />
        <CaretDownOutlined aria-hidden style={{ opacity: active && order === 'desc' ? 1 : 0.3 }} />
      </span>
    </PlainButton>
  );
}

const ariaSort = (column: TransactionSort, sort: TransactionSort, order: SortOrder) =>
  column === sort ? (order === 'asc' ? 'ascending' : 'descending') : undefined;

/**
 * A row's "more" menu. Lists have one per row, so the menu itself is only
 * made once you press the button.
 */
function RowMenu({ label, items }: { label: string; items: MenuProps['items'] }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const button = <Button type="text" icon={<MoreOutlined aria-hidden />} aria-label={label} />;
  if (!used) {
    return cloneElement(button, {
      onClick: () => {
        setUsed(true);
        setOpen(true);
      },
    });
  }
  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      menu={{ items, onClick: () => setOpen(false) }}
    >
      {button}
    </Dropdown>
  );
}

/** How many transactions to draw at a time. */
const ROWS_AT_ONCE = 25;

/** Column widths in pixels; the payee takes what's left, at least PAYEE_MIN. */
const COLUMN_WIDTHS = { date: 120, account: 150, category: 260, amount: 120, balance: 120, actions: 56 };
const PAYEE_MIN = 200;
const tableWidth = (withAccount: boolean, withBalance: boolean) =>
  COLUMN_WIDTHS.date +
  PAYEE_MIN +
  COLUMN_WIDTHS.category +
  COLUMN_WIDTHS.amount +
  COLUMN_WIDTHS.actions +
  (withAccount ? COLUMN_WIDTHS.account : 0) +
  (withBalance ? COLUMN_WIDTHS.balance : 0);

/** What a search can suggest for each field's value. */
export function searchValues(
  field: QueryField,
  data: {
    payees?: { name: string }[];
    categories?: { name: string }[];
    accounts?: Account[];
    tags?: { tag: string }[];
    rows: Transaction[];
  },
): string[] {
  switch (field) {
    case 'payee':
    case 'text':
      return (data.payees ?? []).map((payee) => payee.name);
    case 'memo':
      return data.rows.map((row) => row.memo).filter(Boolean);
    case 'note':
      return data.rows.map((row) => row.note).filter(Boolean);
    case 'category':
      return ['none', 'Ready to Assign', 'Transfer', 'Split', ...(data.categories ?? []).map((category) => category.name)];
    case 'account':
      return (data.accounts ?? []).map((account) => account.name);
    case 'tag':
      return (data.tags ?? []).map((tag) => tag.tag);
    case 'direction':
      return ['in', 'out'];
    case 'date':
      return [toIsoDate(new Date())];
    default:
      return [];
  }
}

/** The schedule a transaction was matched to, opening it for editing. */
function ScheduleTag({ id, name }: { id: string; name: string | undefined }) {
  return (
    <Link to={`/scheduled?edit=${id}`} title="Edit this schedule">
      <Tag color="purple" icon={<RetweetOutlined aria-hidden />} style={{ cursor: 'pointer' }}>
        {name ?? 'Recurring'}
      </Tag>
    </Link>
  );
}

/** The account filter's value for every account, as no account shows the first. */
const ALL_ACCOUNTS = 'all';

/**
 * Every transaction, or one account's. Given a pot's account, that pot's,
 * without the page's heading and account controls, for the pot's own page.
 */
export function TransactionsPage({ pot }: { pot?: string } = {}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const accounts = useAccounts();
  // With nothing else to narrow it, the list opens on the first account in the sidebar.
  const narrowed = ['accountId', 'uncategorised', 'recurringId', 'categoryId', 'month', 'tag'].some((key) => params.has(key));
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
  const recurringId = params.get('recurringId') ?? undefined;
  const categoryId = params.get('categoryId') ?? undefined;
  const monthParam = params.get('month');
  const month = monthParam && isMonth(monthParam) ? monthParam : undefined;
  const tag = params.get('tag') ?? undefined;
  const q = params.get('q') ?? '';
  const sortParam = params.get('sort');
  const sort: TransactionSort = isSort(sortParam) ? sortParam : 'date';
  const order: SortOrder =
    params.get('order') === 'asc' || params.get('order') === 'desc' ? (params.get('order') as SortOrder) : FIRST_ORDER[sort];
  const tags = useTags();
  const payees = usePayees();
  const categories = useCategories();
  const transactions = useTransactions(
    { accountId, uncategorised, recurringId, month, tag, categoryId, q, sort, order },
    // Waits to know the first account rather than fetching every account's first.
    Boolean(pot || narrowed || !accounts.isPending),
  );
  const recurring = useRecurring();
  const pending = usePending(accountId);
  // Pending payments go above the rest, so they only show in the usual order, unfiltered.
  // Pots have no pending payments of their own.
  const showPending = sort === 'date' && order === 'desc' && !uncategorised && !recurringId && !month && !tag && !categoryId && !pot && !q;
  const recurringName = new Map(recurring.data?.map((series) => [series.id, series.name]));
  const rows = transactions.data?.pages.flatMap((page) => page.items) ?? [];
  // A screenful or so is drawn at first, and more as you scroll, so opening
  // the page, or leaving it, never waits for every row to be drawn.
  const [drawn, setDrawn] = useState(ROWS_AT_ONCE);
  // As a transition, so pressing a link meanwhile goes first.
  const showMore = () => startTransition(() => setDrawn((count) => count + ROWS_AT_ONCE));

  const update = useOptimistic({
    mutationFn: ({ id, ...changes }: { id: string; categoryId: string | null; transferAccountId: string | null }) =>
      unwrap(client.transactions[':id'].$patch({ param: { id }, json: changes })),
    // A transfer adds or takes away its other side, in another account.
    affects: [['transactions'], ['budget'], ['accounts']],
    update: (queryClient, { id, ...changes }) =>
      updateTransactions(queryClient, (transaction) => (transaction.id === id ? { ...transaction, ...changes } : transaction)),
  });
  const split = useOptimistic({
    mutationFn: (input: { id: string; splits: Split[] }) =>
      unwrap(client.transactions[':id'].splits.$put({ param: { id: input.id }, json: { splits: input.splits } })),
    // A part that is a transfer adds a transaction in another account.
    affects: [['transactions'], ['budget'], ['accounts']],
    update: (queryClient, { id, splits }) =>
      updateTransactions(queryClient, (transaction) =>
        transaction.id === id ? { ...transaction, splits, categoryId: splits.length > 0 ? SPLIT_CATEGORY_ID : null } : transaction,
      ),
  });
  const categorisePending = useOptimistic({
    mutationFn: ({ payment, ...choice }: { payment: PendingTransaction; categoryId: string | null; transferAccountId: string | null }) =>
      unwrap(
        client.pending[':accountId'][':importId'].$put({
          param: { accountId: payment.accountId, importId: payment.importId },
          json: choice,
        }),
      ),
    affects: [['pending']],
    update: (queryClient, { payment, ...choice }) => {
      for (const [queryKey] of queryClient.getQueriesData({ queryKey: ['pending'] })) {
        updateList<PendingTransaction>(queryClient, queryKey, (list) =>
          list.map((item) => (item.accountId === payment.accountId && item.importId === payment.importId ? { ...item, ...choice } : item)),
        );
      }
    },
  });
  const [dialog, setDialog] = useState<{ kind: 'split' | 'rule' | 'schedule' | 'edit'; transaction: Transaction } | null>(null);
  const categoryList = categories.data?.categories ?? [];
  const groupList = categories.data?.groups ?? [];

  const remove = useOptimistic({
    mutationFn: (transaction: Transaction) => unwrap(client.transactions[':id'].$delete({ param: { id: transaction.id } })),
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring'], ['tags']],
    update: (queryClient, removed) => {
      updateTransactions(queryClient, (transaction) => (transaction.id === removed.id ? null : transaction));
      adjustBalance(queryClient, removed.accountId, -removed.amount);
    },
  });

  const setFilter = (key: string, value: string | null, replace = false) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace });
  };

  const sortBy = (column: TransactionSort) => {
    const next = new URLSearchParams(params);
    const nextOrder = column === sort ? (order === 'asc' ? 'desc' : 'asc') : FIRST_ORDER[column];
    if (column === 'date' && nextOrder === 'desc') {
      next.delete('sort');
      next.delete('order');
    } else {
      next.set('sort', column);
      next.set('order', nextOrder);
    }
    setParams(next);
  };
  const heading = (column: TransactionSort, label: string, align?: 'right') => (
    <Sortable column={column} label={label} sort={sort} order={order} onSort={sortBy} align={align} />
  );
  // A running balance only makes sense for one account, in date order.
  const showBalance = accountId !== undefined && sort === 'date';
  // Pending payments carry the running balance on from the newest settled one, oldest first.
  const settled = rows[0]?.balance;
  const pendingBalances = (pending.data ?? []).map((_, index, list) =>
    settled === undefined ? undefined : list.slice(index).reduce((total, payment) => total + payment.amount, settled),
  );

  const accountName = new Map(accounts.data?.map((account) => [account.id, account.name]));
  const account = accounts.data?.find((candidate) => candidate.id === accountId);

  return (
    <Flex vertical gap={16}>
      {!pot && (
        <PageHeader
          title={account ? account.name : 'All transactions'}
          extra={
            // Transactions are added on their own page, the one the round button opens on a phone.
            accounts.data &&
            accounts.data.length > 0 && (
              <Button
                type="primary"
                icon={<PlusOutlined aria-hidden />}
                onClick={() => navigate(account ? `/add?account=${account.id}` : '/add')}
              >
                Add transaction
              </Button>
            )
          }
        />
      )}
      {month && (
        <Alert
          type="info"
          showIcon
          icon={<CalendarOutlined aria-hidden />}
          title={
            <>
              Showing {formatMonth(month)} only.{' '}
              <Button type="link" size="small" onClick={() => setFilter('month', null)}>
                Show all months
              </Button>
            </>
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
      {categoryId && (
        <Alert
          type="info"
          showIcon
          icon={<AppstoreOutlined aria-hidden />}
          title={
            <>
              Showing {categoryName(categoryId, categoryList, accounts.data)} only.{' '}
              <Button type="link" size="small" onClick={() => setFilter('categoryId', null)}>
                Show all categories
              </Button>
            </>
          }
        />
      )}
      {recurringId && (
        <Alert
          type="info"
          showIcon
          icon={<RetweetOutlined aria-hidden />}
          title={
            <>
              Showing transactions linked to {recurringName.get(recurringId) ?? 'a recurring transaction'}.{' '}
              <Button type="link" size="small" onClick={() => setFilter('recurringId', null)}>
                Show all
              </Button>
            </>
          }
        />
      )}
      <QueryInput
        value={q}
        onSearch={(query) => setFilter('q', query || null, true)}
        valuesFor={(field) =>
          searchValues(field, {
            payees: payees.data,
            categories: categories.data?.categories,
            accounts: accounts.data,
            tags: tags.data,
            rows,
          })
        }
      />
      <Flex align="flex-end" gap={12} wrap>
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

      {showPending && pending.data && pending.data.length > 0 && (
        <Muted small>
          Pending card payments aren’t in the account’s balance or the budget until the bank settles them, usually within a few days. A
          category you choose for one is kept for when it settles.
        </Muted>
      )}
      {transactions.error && <Alert type="error" title={transactions.error.message} />}

      {/* On a phone the table scrolls sideways by itself, rather than the whole page. */}
      <div className="app-table-wrap">
        {/* Fixed column widths, so loading more rows never moves the columns. */}
        <table className="app-table tx-table" style={{ minWidth: tableWidth(!accountId, showBalance) }}>
          <colgroup>
            <col style={{ width: COLUMN_WIDTHS.date }} />
            {!accountId && <col style={{ width: COLUMN_WIDTHS.account }} />}
            <col />
            <col style={{ width: COLUMN_WIDTHS.category }} />
            <col style={{ width: COLUMN_WIDTHS.amount }} />
            {showBalance && <col style={{ width: COLUMN_WIDTHS.balance }} />}
            <col style={{ width: COLUMN_WIDTHS.actions }} />
          </colgroup>
          <thead>
            <tr>
              <th className="c-date" aria-sort={ariaSort('date', sort, order)}>
                {heading('date', 'Date')}
              </th>
              {!accountId && (
                <th className="hide-narrow" aria-sort={ariaSort('account', sort, order)}>
                  {heading('account', 'Account')}
                </th>
              )}
              <th className="c-payee" aria-sort={ariaSort('payee', sort, order)}>
                {heading('payee', 'Payee')}
              </th>
              <th className="c-cat" aria-sort={ariaSort('category', sort, order)}>
                {heading('category', 'Category')}
              </th>
              <th className="num c-amt" aria-sort={ariaSort('amount', sort, order)}>
                {heading('amount', 'Amount', 'right')}
              </th>
              {showBalance && <th className="num c-bal">Balance</th>}
              <th className="c-act" />
            </tr>
          </thead>
          <tbody>
            {showPending &&
              pending.data?.map((payment, index) => (
                <tr key={`pending-${payment.importId}`} data-testid={`pending-${payment.payee}`} className="app-table-muted">
                  <td className="c-date" style={{ whiteSpace: 'nowrap' }}>
                    {formatDate(payment.date)}
                  </td>
                  {!accountId && <td className="hide-narrow">{accountName.get(payment.accountId)}</td>}
                  <td className="c-payee">
                    <Typography.Text>{payment.payee}</Typography.Text>
                    <Flex gap={4} wrap>
                      <Tag>Pending</Tag>
                      {payment.typedId && (
                        <Tag color="green" title="Paired with what you typed in, which it becomes when it settles">
                          Typed in
                        </Tag>
                      )}
                      {payment.recurringId && <ScheduleTag id={payment.recurringId} name={recurringName.get(payment.recurringId)} />}
                    </Flex>
                  </td>
                  <td className="c-cat">
                    {payment.categoryId === SPLIT_CATEGORY_ID ? (
                      <Muted small>Split</Muted>
                    ) : (
                      <LazyCategorySelect
                        label={`Category for pending ${payment.payee}`}
                        value={toChoice(payment.categoryId, payment.transferAccountId)}
                        groups={groupList}
                        categories={categoryList}
                        transferAccounts={transferTargets(accounts.data, payment.accountId)}
                        onChange={(choice) => categorisePending.mutate({ payment, ...fromChoice(choice) })}
                      />
                    )}
                  </td>
                  <td className="num c-amt">
                    <Amount value={payment.amount} strong />
                  </td>
                  {showBalance && (
                    <td className="num c-bal" data-testid="balance">
                      {pendingBalances[index] !== undefined && <Amount value={pendingBalances[index]} />}
                    </td>
                  )}
                  <td className="c-act" />
                </tr>
              ))}
            {rows.slice(0, drawn).map((transaction) => {
              return (
                <tr key={transaction.id} data-testid={`transaction-${transaction.payee}`}>
                  <td className="c-date" style={{ whiteSpace: 'nowrap' }}>
                    {formatDate(transaction.date)}
                  </td>
                  {!accountId && <td className="hide-narrow">{accountName.get(transaction.accountId)}</td>}
                  <td className="c-payee">
                    <Typography.Text>{transaction.payee}</Typography.Text>
                    {transaction.recurringId && (
                      <div>
                        <ScheduleTag id={transaction.recurringId} name={recurringName.get(transaction.recurringId)} />
                      </div>
                    )}
                    {transaction.memo && (
                      <div>
                        <Muted small>{transaction.memo}</Muted>
                      </div>
                    )}
                    {transaction.note && (
                      <Typography.Text italic style={{ display: 'block', fontSize: 12, whiteSpace: 'pre-line' }} data-testid="note">
                        {transaction.note}
                      </Typography.Text>
                    )}
                    {transaction.tags.length > 0 && (
                      <Flex gap={4} wrap style={{ marginTop: 2 }}>
                        {transaction.tags.map((name) => (
                          <PlainButton key={name} aria-label={`Show transactions tagged ${name}`} onClick={() => setFilter('tag', name)}>
                            <Tag
                              color={name === tag ? 'blue-inverse' : 'blue'}
                              icon={<TagOutlined aria-hidden />}
                              style={{ cursor: 'pointer' }}
                            >
                              {name}
                            </Tag>
                          </PlainButton>
                        ))}
                      </Flex>
                    )}
                  </td>
                  <td className="c-cat">
                    {transaction.categoryId === SPLIT_CATEGORY_ID ? (
                      <Input
                        aria-label={`Category for ${transaction.payee}`}
                        value={`Split: ${transaction.splits
                          .map(
                            (part) =>
                              categoryName(toChoice(part.categoryId, part.transferAccountId), categoryList, accounts.data) +
                              (part.payee ? ` (${part.payee})` : ''),
                          )
                          .join(', ')}`}
                        readOnly
                        size="small"
                        style={{ cursor: 'pointer' }}
                        onFocus={() => setDialog({ kind: 'split', transaction })}
                      />
                    ) : (
                      <LazyCategorySelect
                        label={`Category for ${transaction.payee}`}
                        value={toChoice(transaction.categoryId, transaction.transferAccountId)}
                        groups={groupList}
                        categories={categoryList}
                        transferAccounts={transferTargets(accounts.data, transaction.accountId)}
                        onChange={(choice) => update.mutate({ id: transaction.id, ...fromChoice(choice) })}
                        onSplit={() => setDialog({ kind: 'split', transaction })}
                      />
                    )}
                  </td>
                  <td className="num c-amt">
                    <Amount value={transaction.amount} strong />
                  </td>
                  {showBalance && (
                    <td className="num c-bal" data-testid="balance">
                      {transaction.balance !== undefined && <Amount value={transaction.balance} />}
                    </td>
                  )}
                  <td className="c-act">
                    <Flex gap={2}>
                      <RowMenu
                        label={`More for ${transaction.payee}`}
                        items={[
                          {
                            key: 'edit',
                            icon: <EditOutlined aria-hidden />,
                            label: 'Edit',
                            onClick: () => setDialog({ kind: 'edit', transaction }),
                          },
                          {
                            key: 'rule',
                            icon: <FilterOutlined aria-hidden />,
                            label: 'Create a rule from this',
                            onClick: () => setDialog({ kind: 'rule', transaction }),
                          },
                          {
                            key: 'schedule',
                            icon: <ScheduleOutlined aria-hidden />,
                            label: 'Schedule this',
                            onClick: () => setDialog({ kind: 'schedule', transaction }),
                          },
                          {
                            key: 'split',
                            icon: <SplitCellsOutlined aria-hidden />,
                            label: 'Split across categories',
                            onClick: () => setDialog({ kind: 'split', transaction }),
                          },
                        ]}
                      />
                      <DeleteButton
                        label={`Delete ${transaction.payee}`}
                        warning={deleteWarning(transaction, accounts.data)}
                        onConfirm={() => remove.mutate(transaction)}
                      />
                    </Flex>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {transactions.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      <MoreRows transactions={transactions} hiddenRows={drawn < rows.length} onShowMore={showMore} />
      {transactions.data && rows.length === 0 && (
        <Muted>{pot ? 'No money has moved in or out of this pot yet.' : 'No transactions.'}</Muted>
      )}

      <Modal
        open={dialog !== null}
        onCancel={() => setDialog(null)}
        title={dialog ? DIALOG_TITLES[dialog.kind] : ''}
        width={dialog?.kind === 'split' ? 720 : 900}
        footer={null}
        destroyOnHidden
      >
        {dialog?.kind === 'split' && (
          <SplitEditor
            transaction={dialog.transaction}
            groups={groupList}
            categories={categoryList}
            transferAccounts={transferTargets(accounts.data, dialog.transaction.accountId)}
            onSave={(splits) => {
              split.mutate({ id: dialog.transaction.id, splits });
              setDialog(null);
            }}
          />
        )}
        {dialog?.kind === 'edit' && (
          <EditTransactionForm transaction={dialog.transaction} accounts={accounts.data ?? []} onDone={() => setDialog(null)} />
        )}
        {dialog?.kind === 'rule' && <RuleForm rule={null} initial={ruleFrom(dialog.transaction)} onDone={() => setDialog(null)} />}
        {dialog?.kind === 'schedule' && (
          <RecurringForm series={null} initial={scheduleFrom(dialog.transaction)} onDone={() => setDialog(null)} />
        )}
      </Modal>
    </Flex>
  );
}
