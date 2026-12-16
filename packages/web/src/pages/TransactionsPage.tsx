import {
  SPLIT_CATEGORY_ID,
  TRANSACTION_SORTS,
  formatMonth,
  isMonth,
  toIsoDate,
  type Account,
  type PendingTransaction,
  type SortOrder,
  type Split,
  type Transaction,
  type TransactionSort,
} from '@budget/core';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Menu,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import {
  IconArrowsSplit,
  IconCalendar,
  IconCalendarRepeat,
  IconChevronDown,
  IconChevronUp,
  IconDots,
  IconFilter,
  IconPencil,
  IconRepeat,
  IconSelector,
  IconTag,
} from '@tabler/icons-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { addTransaction, adjustBalance, isUnsaved, tempId, updateList, updateTransactions } from '../cache.ts';
import { CategorySelect, fromChoice, LazyCategorySelect, toChoice } from '../components/CategorySelect.tsx';
import { DeleteButton } from '../components/DeleteButton.tsx';
import { EditTransactionForm } from '../components/EditTransactionForm.tsx';
import { SplitEditor } from '../components/SplitEditor.tsx';
import { categoryName } from '../conditions.ts';
import { ruleFrom, scheduleFrom } from '../fromTransaction.ts';
import { RecurringForm } from './RecurringPage.tsx';
import { RuleForm } from './RulesPage.tsx';
import { amountColor, formatDate, money, parseMoneyInput } from '../format.ts';
import { notifyError } from '../notify.ts';
import { useAccounts, useCategories, useOptimistic, usePending, useRecurring, useTags, useTransactions } from '../queries.ts';

interface NewTransaction {
  accountId: string;
  date: string;
  payee: string;
  amount: number;
  categoryId: string | null;
  transferAccountId: string | null;
}

/** Accounts a transaction in one account can be a transfer to or from. */
export const transferTargets = (accounts: Account[] | undefined, accountId: string | null) =>
  (accounts ?? []).filter((account) => account.id !== accountId && !account.closed);

function AddTransactionForm({ accounts, defaultAccountId }: { accounts: Account[]; defaultAccountId?: string }) {
  const categories = useCategories();
  const [accountId, setAccountId] = useState<string | null>(defaultAccountId ?? (accounts[0] as Account).id);
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [payee, setPayee] = useState('');
  const [direction, setDirection] = useState<'outflow' | 'inflow'>('outflow');
  const [amount, setAmount] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const create = useOptimistic({
    mutationFn: (input: NewTransaction) => unwrap(client.transactions.$post({ json: input })),
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring']],
    update: (queryClient, input) => {
      addTransaction(queryClient, {
        id: tempId(),
        memo: '',
        note: '',
        tags: [],
        source: 'manual',
        recurringId: null,
        splits: [],
        ...input,
      });
      adjustBalance(queryClient, input.accountId, input.amount);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseMoneyInput(amount);
    if (!accountId || parsed === null || parsed === 0) {
      notifyError(new Error('Choose an account and enter an amount, like 12.50'));
      return;
    }
    const signed = direction === 'outflow' ? -Math.abs(parsed) : Math.abs(parsed);
    // The form clears once it's saved, so nothing typed is lost if the server refuses it.
    create.mutate(
      { accountId, date, payee, amount: signed, ...fromChoice(choice) },
      {
        onSuccess: () => {
          setPayee('');
          setAmount('');
          setChoice(null);
        },
      },
    );
  };

  return (
    <Card withBorder>
      <form onSubmit={submit} aria-label="Add transaction">
        <Group align="end" wrap="wrap">
          <Select
            label="Account"
            data={accounts.map((account) => ({ value: account.id, label: account.name }))}
            value={accountId}
            onChange={setAccountId}
            allowDeselect={false}
            w={200}
          />
          <TextInput label="Date" type="date" value={date} onChange={(event) => setDate(event.currentTarget.value)} required />
          <TextInput label="Payee" value={payee} onChange={(event) => setPayee(event.currentTarget.value)} />
          <SegmentedControl
            aria-label="Direction"
            value={direction}
            onChange={(value) => setDirection(value as 'outflow' | 'inflow')}
            data={[
              { value: 'outflow', label: 'Outflow' },
              { value: 'inflow', label: 'Inflow' },
            ]}
          />
          <TextInput label="Amount" value={amount} onChange={(event) => setAmount(event.currentTarget.value)} w={120} />
          <CategorySelect
            label="Category"
            hideLabel={false}
            value={choice}
            groups={categories.data?.groups ?? []}
            categories={categories.data?.categories ?? []}
            transferAccounts={transferTargets(accounts, accountId)}
            onChange={setChoice}
          />
          <Button type="submit" loading={create.isPending}>
            Add
          </Button>
        </Group>
      </form>
    </Card>
  );
}

function NextPage({ transactions }: { transactions: ReturnType<typeof useTransactions> }) {
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = transactions;

  // Load the next page well before you scroll to the end, so it's there when you arrive.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !hasNextPage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void fetchNextPage();
      },
      { rootMargin: '1200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasNextPage, fetchNextPage]);

  if (!hasNextPage) return null;
  return (
    <Group justify="center" ref={sentinel}>
      <Button variant="default" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
        Load more
      </Button>
    </Group>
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
  const Icon = active ? (order === 'asc' ? IconChevronUp : IconChevronDown) : IconSelector;
  return (
    <UnstyledButton
      onClick={() => onSort(column)}
      aria-label={`Sort by ${label.toLowerCase()}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontWeight: 'inherit',
        fontSize: 'inherit',
        ...(align === 'right' ? { width: '100%', justifyContent: 'flex-end' } : {}),
      }}
    >
      {label}
      <Icon size={14} stroke={1.5} style={{ opacity: active ? 1 : 0.4 }} />
    </UnstyledButton>
  );
}

const ariaSort = (column: TransactionSort, sort: TransactionSort, order: SortOrder) =>
  column === sort ? (order === 'asc' ? 'ascending' : 'descending') : undefined;

export function TransactionsPage() {
  const [params, setParams] = useSearchParams();
  const accountId = params.get('accountId') ?? undefined;
  const uncategorised = params.get('uncategorised') === 'true';
  const recurringId = params.get('recurringId') ?? undefined;
  const monthParam = params.get('month');
  const month = monthParam && isMonth(monthParam) ? monthParam : undefined;
  const tag = params.get('tag') ?? undefined;
  const sortParam = params.get('sort');
  const sort: TransactionSort = isSort(sortParam) ? sortParam : 'date';
  const order: SortOrder =
    params.get('order') === 'asc' || params.get('order') === 'desc' ? (params.get('order') as SortOrder) : FIRST_ORDER[sort];
  const accounts = useAccounts();
  const tags = useTags();
  const categories = useCategories();
  const transactions = useTransactions({ accountId, uncategorised, recurringId, month, tag, sort, order });
  const recurring = useRecurring();
  const pending = usePending(accountId);
  // Pending payments go above the rest, so they only show in the usual order, unfiltered.
  const showPending = sort === 'date' && order === 'desc' && !uncategorised && !recurringId && !month && !tag;
  const recurringName = new Map(recurring.data?.map((series) => [series.id, series.name]));
  const rows = transactions.data?.pages.flatMap((page) => page.items) ?? [];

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

  const setFilter = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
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
    <Stack>
      <Title order={2}>{account ? account.name : 'All transactions'}</Title>
      {month && (
        <Alert color="blue" icon={<IconCalendar size={16} />}>
          Showing {formatMonth(month)} only.{' '}
          <Button variant="subtle" size="compact-sm" onClick={() => setFilter('month', null)}>
            Show all months
          </Button>
        </Alert>
      )}
      {tag && (
        <Alert color="blue" icon={<IconTag size={16} />}>
          Showing transactions tagged “{tag}”.{' '}
          <Button variant="subtle" size="compact-sm" onClick={() => setFilter('tag', null)}>
            Show all tags
          </Button>
        </Alert>
      )}
      {recurringId && (
        <Alert color="blue" icon={<IconRepeat size={16} />}>
          Showing transactions linked to {recurringName.get(recurringId) ?? 'a recurring transaction'}.{' '}
          <Button variant="subtle" size="compact-sm" onClick={() => setFilter('recurringId', null)}>
            Show all
          </Button>
        </Alert>
      )}
      <Group align="end">
        <Select
          label="Account"
          placeholder="All accounts"
          data={(accounts.data ?? []).map((candidate) => ({ value: candidate.id, label: candidate.name }))}
          value={accountId ?? null}
          onChange={(value) => setFilter('accountId', value)}
          clearable
          w={260}
        />
        <Select
          label="Tag"
          placeholder={tags.data?.length ? 'Any tag' : 'No tags yet'}
          data={(tags.data ?? []).map((item) => ({ value: item.tag, label: `${item.tag} (${item.count})` }))}
          value={tag ?? null}
          onChange={(value) => setFilter('tag', value)}
          searchable
          clearable
          nothingFoundMessage="No tag like that"
          w={220}
        />
        <Switch
          label="Only uncategorised"
          checked={uncategorised}
          onChange={(event) => setFilter('uncategorised', event.currentTarget.checked ? 'true' : null)}
        />
      </Group>

      {accounts.data && accounts.data.length > 0 && (
        <AddTransactionForm key={accountId} accounts={accounts.data} defaultAccountId={accountId} />
      )}
      {showPending && pending.data && pending.data.length > 0 && (
        <Text size="xs" c="dimmed">
          Pending card payments aren’t in the account’s balance or the budget until the bank settles them, usually within a few days. A
          category you choose for one is kept for when it settles.
        </Text>
      )}
      {transactions.error && <Alert color="red">{transactions.error.message}</Alert>}

      {/* On a phone the table scrolls sideways by itself, rather than the whole page. */}
      <Table.ScrollContainer minWidth={560} type="native">
        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th aria-sort={ariaSort('date', sort, order)}>{heading('date', 'Date')}</Table.Th>
              {!accountId && (
                <Table.Th visibleFrom="md" aria-sort={ariaSort('account', sort, order)}>
                  {heading('account', 'Account')}
                </Table.Th>
              )}
              <Table.Th aria-sort={ariaSort('payee', sort, order)}>{heading('payee', 'Payee')}</Table.Th>
              <Table.Th miw={150} w={260} aria-sort={ariaSort('category', sort, order)}>
                {heading('category', 'Category')}
              </Table.Th>
              <Table.Th ta="right" aria-sort={ariaSort('amount', sort, order)}>
                {heading('amount', 'Amount', 'right')}
              </Table.Th>
              {showBalance && <Table.Th ta="right">Balance</Table.Th>}
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {showPending &&
              pending.data?.map((payment, index) => (
                <Table.Tr key={`pending-${payment.importId}`} data-testid={`pending-${payment.payee}`} style={{ opacity: 0.6 }}>
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>{formatDate(payment.date)}</Table.Td>
                  {!accountId && <Table.Td visibleFrom="md">{accountName.get(payment.accountId)}</Table.Td>}
                  <Table.Td>
                    <Text size="sm">{payment.payee}</Text>
                    <Group gap={4}>
                      <Badge size="xs" variant="outline" color="gray">
                        Pending
                      </Badge>
                      {payment.recurringId && (
                        <Badge size="xs" variant="light" color="grape" leftSection={<IconRepeat size={10} />}>
                          {recurringName.get(payment.recurringId) ?? 'Recurring'}
                        </Badge>
                      )}
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    <LazyCategorySelect
                      label={`Category for pending ${payment.payee}`}
                      value={toChoice(payment.categoryId, payment.transferAccountId)}
                      groups={groupList}
                      categories={categoryList}
                      transferAccounts={transferTargets(accounts.data, payment.accountId)}
                      onChange={(choice) => categorisePending.mutate({ payment, ...fromChoice(choice) })}
                    />
                  </Table.Td>
                  <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                    <Text fw={500} c={amountColor(payment.amount)}>
                      {money(payment.amount)}
                    </Text>
                  </Table.Td>
                  {showBalance && (
                    <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }} data-testid="balance">
                      {pendingBalances[index] !== undefined && (
                        <Text size="sm" c={amountColor(pendingBalances[index])}>
                          {money(pendingBalances[index])}
                        </Text>
                      )}
                    </Table.Td>
                  )}
                  <Table.Td />
                </Table.Tr>
              ))}
            {rows.map((transaction) => {
              const unsaved = isUnsaved(transaction.id);
              return (
                <Table.Tr
                  key={transaction.id}
                  data-testid={`transaction-${transaction.payee}`}
                  style={unsaved ? { opacity: 0.6 } : undefined}
                >
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>{formatDate(transaction.date)}</Table.Td>
                  {!accountId && <Table.Td visibleFrom="md">{accountName.get(transaction.accountId)}</Table.Td>}
                  <Table.Td>
                    <Text size="sm">{transaction.payee}</Text>
                    {transaction.recurringId && (
                      <Badge size="xs" variant="light" color="grape" leftSection={<IconRepeat size={10} />}>
                        {recurringName.get(transaction.recurringId) ?? 'Recurring'}
                      </Badge>
                    )}
                    {transaction.memo && (
                      <Text size="xs" c="dimmed">
                        {transaction.memo}
                      </Text>
                    )}
                    {transaction.note && (
                      <Text size="xs" fs="italic" style={{ whiteSpace: 'pre-line' }} data-testid="note">
                        {transaction.note}
                      </Text>
                    )}
                    {transaction.tags.length > 0 && (
                      <Group gap={4} mt={2}>
                        {transaction.tags.map((name) => (
                          <Badge
                            key={name}
                            component="button"
                            type="button"
                            size="xs"
                            variant={name === tag ? 'filled' : 'light'}
                            color="blue"
                            leftSection={<IconTag size={10} />}
                            style={{ cursor: 'pointer', textTransform: 'none' }}
                            aria-label={`Show transactions tagged ${name}`}
                            onClick={() => setFilter('tag', name)}
                          >
                            {name}
                          </Badge>
                        ))}
                      </Group>
                    )}
                  </Table.Td>
                  <Table.Td>
                    {unsaved ? (
                      <Text size="xs" c="dimmed">
                        Saving…
                      </Text>
                    ) : transaction.categoryId === SPLIT_CATEGORY_ID ? (
                      <TextInput
                        aria-label={`Category for ${transaction.payee}`}
                        value={`Split: ${transaction.splits
                          .map(
                            (part) =>
                              categoryName(toChoice(part.categoryId, part.transferAccountId), categoryList, accounts.data) +
                              (part.payee ? ` (${part.payee})` : ''),
                          )
                          .join(', ')}`}
                        readOnly
                        size="xs"
                        styles={{ input: { cursor: 'pointer' } }}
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
                  </Table.Td>
                  <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                    <Text fw={500} c={amountColor(transaction.amount)}>
                      {money(transaction.amount)}
                    </Text>
                  </Table.Td>
                  {showBalance && (
                    <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }} data-testid="balance">
                      {transaction.balance !== undefined && (
                        <Text size="sm" c={amountColor(transaction.balance)}>
                          {money(transaction.balance)}
                        </Text>
                      )}
                    </Table.Td>
                  )}
                  <Table.Td>
                    <Group gap={2} wrap="nowrap">
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <ActionIcon variant="subtle" color="gray" aria-label={`More for ${transaction.payee}`} disabled={unsaved}>
                            <IconDots size={16} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => setDialog({ kind: 'edit', transaction })}>
                            Edit
                          </Menu.Item>
                          <Menu.Item leftSection={<IconFilter size={14} />} onClick={() => setDialog({ kind: 'rule', transaction })}>
                            Create a rule from this
                          </Menu.Item>
                          <Menu.Item
                            leftSection={<IconCalendarRepeat size={14} />}
                            onClick={() => setDialog({ kind: 'schedule', transaction })}
                          >
                            Schedule this
                          </Menu.Item>
                          <Menu.Item leftSection={<IconArrowsSplit size={14} />} onClick={() => setDialog({ kind: 'split', transaction })}>
                            Split across categories
                          </Menu.Item>
                        </Menu.Dropdown>
                      </Menu>
                      <DeleteButton
                        label={`Delete ${transaction.payee}`}
                        warning={deleteWarning(transaction, accounts.data)}
                        disabled={unsaved}
                        onConfirm={() => remove.mutate(transaction)}
                      />
                    </Group>
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {transactions.isPending && (
        <Group justify="center">
          <Loader size="sm" />
        </Group>
      )}
      <NextPage transactions={transactions} />
      {transactions.data && rows.length === 0 && <Text c="dimmed">No transactions.</Text>}

      <Modal
        opened={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog ? DIALOG_TITLES[dialog.kind] : ''}
        size={dialog?.kind === 'split' ? 'lg' : 'xl'}
        closeButtonProps={{ 'aria-label': 'Close' }}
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
    </Stack>
  );
}
