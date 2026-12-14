import { toIsoDate, type Account } from '@budget/core';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconRepeat, IconTrash } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { CategorySelect } from '../components/CategorySelect.tsx';
import { amountColor, formatDate, money, parseMoneyInput } from '../format.ts';
import { notifyError } from '../notify.ts';
import { useAccounts, useAction, useCategories, useRecurring, useTransactions } from '../queries.ts';

/** Rows shown at a time. Each row has its own category picker, so thousands at once freeze the page. */
export const PAGE_SIZE = 100;

interface NewTransaction {
  accountId: string;
  date: string;
  payee: string;
  amount: number;
  categoryId: string | null;
}

function AddTransactionForm({ accounts, defaultAccountId }: { accounts: Account[]; defaultAccountId?: string }) {
  const categories = useCategories();
  const [accountId, setAccountId] = useState<string | null>(defaultAccountId ?? (accounts[0] as Account).id);
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [payee, setPayee] = useState('');
  const [direction, setDirection] = useState<'outflow' | 'inflow'>('outflow');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const create = useAction((input: NewTransaction) => unwrap(client.transactions.$post({ json: input })));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseMoneyInput(amount);
    if (!accountId || parsed === null || parsed === 0) {
      notifyError(new Error('Choose an account and enter an amount, like 12.50'));
      return;
    }
    const signed = direction === 'outflow' ? -Math.abs(parsed) : Math.abs(parsed);
    await create.mutateAsync({ accountId, date, payee, amount: signed, categoryId }).then(() => {
      setPayee('');
      setAmount('');
      setCategoryId(null);
    }, notifyError);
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
            value={categoryId}
            groups={categories.data?.groups ?? []}
            categories={categories.data?.categories ?? []}
            onChange={setCategoryId}
          />
          <Button type="submit" loading={create.isPending}>
            Add
          </Button>
        </Group>
      </form>
    </Card>
  );
}

export function TransactionsPage() {
  const [params, setParams] = useSearchParams();
  const accountId = params.get('accountId') ?? undefined;
  const uncategorised = params.get('uncategorised') === 'true';
  const accounts = useAccounts();
  const categories = useCategories();
  const recurringId = params.get('recurringId') ?? undefined;
  const transactions = useTransactions({ accountId, uncategorised, recurringId });
  const recurring = useRecurring();
  const recurringName = new Map(recurring.data?.map((series) => [series.id, series.name]));
  const [shown, setShown] = useState(PAGE_SIZE);
  const total = transactions.data?.length ?? 0;

  const update = useAction((input: { id: string; categoryId: string | null }) =>
    unwrap(client.transactions[':id'].$patch({ param: { id: input.id }, json: { categoryId: input.categoryId } })),
  );
  const remove = useAction((id: string) => unwrap(client.transactions[':id'].$delete({ param: { id } })));

  const setFilter = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
    setShown(PAGE_SIZE);
  };

  const accountName = new Map(accounts.data?.map((account) => [account.id, account.name]));
  const account = accounts.data?.find((candidate) => candidate.id === accountId);

  return (
    <Stack>
      <Title order={2}>{account ? account.name : 'All transactions'}</Title>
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
        <Switch
          label="Only uncategorised"
          checked={uncategorised}
          onChange={(event) => setFilter('uncategorised', event.currentTarget.checked ? 'true' : null)}
        />
      </Group>

      {accounts.data && accounts.data.length > 0 && (
        <AddTransactionForm key={accountId} accounts={accounts.data} defaultAccountId={accountId} />
      )}
      {transactions.error && <Alert color="red">{transactions.error.message}</Alert>}

      <Table striped highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Date</Table.Th>
            {!accountId && <Table.Th>Account</Table.Th>}
            <Table.Th>Payee</Table.Th>
            <Table.Th w={260}>Category</Table.Th>
            <Table.Th ta="right">Amount</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {transactions.data?.slice(0, shown).map((transaction) => (
            <Table.Tr key={transaction.id} data-testid={`transaction-${transaction.payee}`}>
              <Table.Td style={{ whiteSpace: 'nowrap' }}>{formatDate(transaction.date)}</Table.Td>
              {!accountId && <Table.Td>{accountName.get(transaction.accountId)}</Table.Td>}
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
              </Table.Td>
              <Table.Td>
                <CategorySelect
                  label={`Category for ${transaction.payee}`}
                  value={transaction.categoryId}
                  groups={categories.data?.groups ?? []}
                  categories={categories.data?.categories ?? []}
                  onChange={(categoryId) => update.mutate({ id: transaction.id, categoryId }, { onError: notifyError })}
                />
              </Table.Td>
              <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                <Text fw={500} c={amountColor(transaction.amount)}>
                  {money(transaction.amount)}
                </Text>
              </Table.Td>
              <Table.Td>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={`Delete ${transaction.payee}`}
                  onClick={() => remove.mutate(transaction.id, { onError: notifyError })}
                >
                  <IconTrash size={16} />
                </ActionIcon>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {total > shown && (
        <Group justify="center">
          <Text size="sm" c="dimmed">
            Showing {shown} of {total}
          </Text>
          <Button variant="default" onClick={() => setShown(shown + PAGE_SIZE)}>
            Show {Math.min(PAGE_SIZE, total - shown)} more
          </Button>
        </Group>
      )}
      {total === 0 && transactions.data && <Text c="dimmed">No transactions.</Text>}
    </Stack>
  );
}
