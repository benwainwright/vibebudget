import { ACCOUNT_TYPES, type Account, type AccountType } from '@budget/core';
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Group,
  Menu,
  Modal,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  IconArrowMerge,
  IconBuildingBank,
  IconCash,
  IconDots,
  IconEye,
  IconEyeOff,
  IconPencil,
  IconPlugConnected,
  IconPlugConnectedX,
  IconPlus,
  IconRefresh,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { client, unwrap } from '../api.ts';
import { amountColor, money, parseMoneyInput } from '../format.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { isUnsaved, tempId, updateList } from '../cache.ts';
import { useAccounts, useBankStatus, useOptimistic, useSyncAccount, useSyncingAccounts } from '../queries.ts';
import { browser } from './LinkBankPage.tsx';

const TYPE_LABELS: Record<AccountType, string> = {
  current: 'Current account',
  savings: 'Savings',
  credit: 'Credit card',
  cash: 'Cash',
};

interface NewAccount {
  name: string;
  type: AccountType;
  startingBalance: number;
  onBudget: boolean;
}

function AddAccountForm({ onDone, preset }: { onDone: () => void; preset?: { name: string; type: AccountType } }) {
  const [name, setName] = useState(preset?.name ?? '');
  const [type, setType] = useState<AccountType>(preset?.type ?? 'current');
  const [balance, setBalance] = useState('0.00');
  const [onBudget, setOnBudget] = useState(true);
  const create = useOptimistic({
    mutationFn: (input: NewAccount) => unwrap(client.accounts.$post({ json: input })),
    affects: [['accounts'], ['budget'], ['transactions']],
    update: (queryClient, { startingBalance, ...input }) =>
      updateList<Account>(queryClient, ['accounts'], (accounts) => [
        ...accounts,
        {
          id: tempId(),
          ...input,
          closed: false,
          hidden: false,
          currency: 'GBP',
          balance: startingBalance,
          bankBalance: null,
          lastSyncedAt: null,
          bank: null,
        },
      ]),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const startingBalance = parseMoneyInput(balance);
    if (startingBalance === null) {
      notifyError(new Error('Enter the balance as a number, like 1250.00'));
      return;
    }
    create.mutate({ name, type, startingBalance, onBudget });
    onDone();
  };

  return (
    <form onSubmit={submit}>
      <Stack>
        <TextInput label="Account name" value={name} onChange={(event) => setName(event.currentTarget.value)} required />
        <Select
          label="Type"
          data={ACCOUNT_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))}
          value={type}
          onChange={(value) => setType(value as AccountType)}
          allowDeselect={false}
        />
        <TextInput
          label="Current balance"
          description={
            type === 'credit'
              ? 'What you owe on the card now, as a negative amount such as -250.00.'
              : 'Money in this account now. It becomes Ready to Assign.'
          }
          value={balance}
          onChange={(event) => setBalance(event.currentTarget.value)}
        />
        <Switch
          label="Include in budget"
          description="Turn off for tracking accounts such as pensions or investments."
          checked={onBudget}
          onChange={(event) => setOnBudget(event.currentTarget.checked)}
        />
        <Button type="submit">Add account</Button>
      </Stack>
    </form>
  );
}

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Sends you back through the bank's approval to renew access for a linked account. */
async function reconnect(bank: NonNullable<Account['bank']>) {
  try {
    const { link } = await unwrap(
      client.bank.links.$post({
        json: { institutionId: bank.institutionId, redirectOrigin: window.location.origin, provider: bank.provider },
      }),
    );
    browser.go(link);
  } catch (error) {
    notifyError(error as Error);
  }
}

interface AccountChanges {
  name: string;
  type: AccountType;
  onBudget: boolean;
  closed: boolean;
}

/** Renames an account, changes its type, or takes it in or out of the budget, or closes it. */
export function EditAccountForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const [name, setName] = useState(account.name);
  const [type, setType] = useState<AccountType>(account.type);
  const [onBudget, setOnBudget] = useState(account.onBudget);
  const [closed, setClosed] = useState(account.closed);
  const save = useOptimistic({
    mutationFn: (changes: AccountChanges) => unwrap(client.accounts[':id'].$patch({ param: { id: account.id }, json: changes })),
    // Taking an account in or out of the budget changes Ready to Assign.
    affects: [['accounts'], ['budget']],
    update: (queryClient, changes) =>
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((item) => (item.id === account.id ? { ...item, ...changes } : item)),
      ),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() === '') return;
    save.mutate({ name: name.trim(), type, onBudget, closed });
    onDone();
  };
  return (
    <form onSubmit={submit} aria-label="Edit account">
      <Stack>
        <TextInput label="Account name" value={name} onChange={(event) => setName(event.currentTarget.value)} required />
        <Select
          label="Type"
          data={ACCOUNT_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))}
          value={type}
          onChange={(value) => setType(value as AccountType)}
          allowDeselect={false}
        />
        <Switch
          label="Include in budget"
          description="Turn off for tracking accounts such as pensions or investments. Its money then leaves Ready to Assign."
          checked={onBudget}
          onChange={(event) => setOnBudget(event.currentTarget.checked)}
        />
        <Switch
          label="Closed"
          description="A closed account stops syncing and leaves the sidebar. Its transactions stay."
          checked={closed}
          onChange={(event) => setClosed(event.currentTarget.checked)}
        />
        <Button type="submit">Save</Button>
      </Stack>
    </form>
  );
}

/** When the bank's last balance and the app's differ: says by how much, and offers to match the bank. */
function BalanceCheck({ account }: { account: Account }) {
  const reconcile = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].reconcile.$post({ param: { id } })),
    affects: [['accounts'], ['budget'], ['transactions']],
    // Only offered while the bank has given a balance.
    update: (queryClient, id) =>
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((item) => (item.id === id ? { ...item, balance: account.bankBalance as number } : item)),
      ),
  });
  if (account.bankBalance === null || account.bankBalance === account.balance) return null;
  return (
    <Stack gap={2} align="end" data-testid="balance-check">
      <Text size="xs" c="orange" title="Transactions may be missing, deleted, or not yet sent by the bank">
        Bank says {money(account.bankBalance, account.currency)}
      </Text>
      <Button
        size="compact-xs"
        variant="subtle"
        color="orange"
        title="Adds a balance adjustment today, which goes to or comes out of Ready to Assign"
        onClick={() => reconcile.mutate(account.id)}
      >
        Match bank
      </Button>
    </Stack>
  );
}

/**
 * Gives a newly linked account's bank link to an older copy of the account,
 * such as an imported one, for banks that don't recognise it as the same.
 */
export function CombineForm({ account, older, onDone }: { account: Account; older: Account[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<string | null>(older.length === 1 ? (older[0] as Account).id : null);
  const combine = useMutation({
    mutationFn: (toAccountId: string) =>
      unwrap(client.accounts[':id']['move-link'].$post({ param: { id: account.id }, json: { toAccountId } })),
    onSuccess: async (result) => {
      notifySuccess(
        `${result.account.name} is linked to ${(account.bank as NonNullable<Account['bank']>).institutionName}` +
          (result.imported > 0 ? `, with ${result.imported} new transaction${result.imported === 1 ? '' : 's'}` : ''),
      );
      onDone();
      await queryClient.invalidateQueries();
    },
    onError: notifyError,
  });
  return (
    <Stack>
      <Text size="sm">
        Use this bank link for an account you already have, such as one you imported. That account keeps its history and syncs on from where
        it left off. {account.name} and the transactions it just brought in are deleted, so nothing is counted twice.
      </Text>
      <Select
        label="Account to keep"
        data={older.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
        value={target}
        onChange={setTarget}
        allowDeselect={false}
        comboboxProps={{ withinPortal: false }}
      />
      <Group justify="end">
        <Button variant="default" onClick={onDone}>
          Cancel
        </Button>
        <Button disabled={target === null} loading={combine.isPending} onClick={() => combine.mutate(target as string)}>
          Combine
        </Button>
      </Group>
    </Stack>
  );
}

/** Editing, hiding, unlinking or deleting an account; the last two are confirmed first. */
function AccountActions({ account, older }: { account: Account; older: Account[] }) {
  const [confirming, setConfirming] = useState<'unlink' | 'delete' | 'edit' | 'combine' | null>(null);
  const hide = useOptimistic({
    mutationFn: (hidden: boolean) => unwrap(client.accounts[':id'].$patch({ param: { id: account.id }, json: { hidden } })),
    affects: [['accounts']],
    update: (queryClient, hidden) =>
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((item) => (item.id === account.id ? { ...item, hidden } : item)),
      ),
  });
  const unlink = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].unlink.$post({ param: { id } })),
    affects: [['accounts'], ['pots']],
    update: (queryClient, id) =>
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((item) => (item.id === id ? { ...item, bank: null } : item)),
      ),
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].$delete({ param: { id } })),
    affects: [['accounts'], ['budget'], ['transactions'], ['pots']],
    update: (queryClient, id) => updateList<Account>(queryClient, ['accounts'], (accounts) => accounts.filter((item) => item.id !== id)),
  });
  const confirm = () => {
    if (confirming === 'unlink') unlink.mutate(account.id);
    else remove.mutate(account.id);
    setConfirming(null);
  };

  return (
    <>
      <Menu position="bottom-end">
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" aria-label={`More for ${account.name}`}>
            <IconDots size={16} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => setConfirming('edit')}>
            Edit account
          </Menu.Item>
          {account.bank && older.length > 0 && (
            <Menu.Item leftSection={<IconArrowMerge size={14} />} onClick={() => setConfirming('combine')}>
              Combine with an older copy
            </Menu.Item>
          )}
          <Menu.Item
            leftSection={account.hidden ? <IconEye size={14} /> : <IconEyeOff size={14} />}
            onClick={() => hide.mutate(!account.hidden)}
          >
            {account.hidden ? 'Show in sidebar' : 'Hide from sidebar'}
          </Menu.Item>
          {account.bank && (
            <Menu.Item leftSection={<IconPlugConnectedX size={14} />} onClick={() => setConfirming('unlink')}>
              Unlink from {account.bank.institutionName}
            </Menu.Item>
          )}
          <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => setConfirming('delete')}>
            Delete account
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <Modal opened={confirming === 'combine'} onClose={() => setConfirming(null)} title={`Combine ${account.name}`}>
        <CombineForm account={account} older={older} onDone={() => setConfirming(null)} />
      </Modal>
      <Modal opened={confirming === 'edit'} onClose={() => setConfirming(null)} title={`Edit ${account.name}`}>
        <EditAccountForm account={account} onDone={() => setConfirming(null)} />
      </Modal>
      <Modal
        opened={confirming === 'unlink' || confirming === 'delete'}
        onClose={() => setConfirming(null)}
        title={confirming === 'unlink' ? `Unlink ${account.name}?` : `Delete ${account.name}?`}
      >
        <Stack>
          <Text size="sm">
            {confirming === 'unlink'
              ? 'It stops syncing and the app forgets its bank access. The account and its transactions stay, as a manual account. Linking the same bank account again picks it back up.'
              : 'The account and all its transactions are deleted, which changes your budget. This can’t be undone.'}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button color={confirming === 'delete' ? 'red' : undefined} onClick={confirm}>
              {confirming === 'unlink' ? 'Unlink' : 'Delete'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

export function AccountsPage() {
  const accounts = useAccounts();
  const bank = useBankStatus();
  const navigate = useNavigate();
  const [adding, setAdding] = useState<'account' | 'cash' | null>(null);
  const close = () => setAdding(null);
  const sync = useSyncAccount();
  const syncing = useSyncingAccounts();
  // Accounts that synced before but aren't linked now, such as imported ones.
  const older = (accounts.data ?? []).filter((account) => account.bank === null && account.lastSyncedAt !== null);
  const expired = [
    ...new Set((accounts.data ?? []).flatMap((account) => (account.bank?.status === 'expired' ? [account.bank.institutionName] : []))),
  ];

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Accounts</Title>
        <Group>
          <Button variant="default" leftSection={<IconCash size={16} />} onClick={() => setAdding('cash')}>
            Add cash
          </Button>
          <Button variant="default" leftSection={<IconPlus size={16} />} onClick={() => setAdding('account')}>
            Add account
          </Button>
          <Button leftSection={<IconBuildingBank size={16} />} onClick={() => navigate('/accounts/link')} disabled={!bank.data?.enabled}>
            Link bank account
          </Button>
        </Group>
      </Group>

      {bank.data && !bank.data.enabled && (
        <Alert color="gray">
          Bank syncing is off. Set MONZO_CLIENT_ID and MONZO_CLIENT_SECRET (or ENABLE_BANKING_APPLICATION_ID and ENABLE_BANKING_PRIVATE_KEY)
          on the server to link banks.
        </Alert>
      )}
      {expired.length > 0 && (
        <Alert color="orange" title="Bank access has lapsed">
          {expired.join(' and ')} stopped sharing data, so {expired.length === 1 ? 'it isn’t' : 'they aren’t'} syncing. Press Reconnect next
          to the account and approve access again.
        </Alert>
      )}
      {accounts.error && <Alert color="red">{accounts.error.message}</Alert>}

      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Account</Table.Th>
            <Table.Th>Bank</Table.Th>
            <Table.Th ta="right">Balance</Table.Th>
            <Table.Th />
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {accounts.data?.map((account) => (
            <Table.Tr key={account.id} data-testid={`account-${account.name}`}>
              <Table.Td>
                <Anchor component={Link} to={`/transactions?accountId=${account.id}`}>
                  {account.name}
                </Anchor>
                <Group gap={4}>
                  <Text size="xs" c="dimmed">
                    {TYPE_LABELS[account.type]}
                  </Text>
                  {!account.onBudget && (
                    <Badge size="xs" variant="outline">
                      Tracking
                    </Badge>
                  )}
                  {account.closed && (
                    <Badge size="xs" color="gray">
                      Closed
                    </Badge>
                  )}
                  {account.hidden && (
                    <Badge size="xs" color="gray" variant="light">
                      Hidden
                    </Badge>
                  )}
                </Group>
              </Table.Td>
              <Table.Td>
                {account.bank ? (
                  <Stack gap={0}>
                    <Text size="sm">{account.bank.institutionName}</Text>
                    <Text size="xs" c="dimmed">
                      {account.bank.lastSyncedAt
                        ? `Synced ${new Date(account.bank.lastSyncedAt).toLocaleString('en-GB')}`
                        : 'Not synced yet'}
                    </Text>
                    {account.bank.status === 'expired' ? (
                      <Badge size="xs" color="orange" variant="light">
                        Reconnect needed
                      </Badge>
                    ) : (
                      account.bank.accessExpiresAt && (
                        <Text size="xs" c="dimmed">
                          Reconnect by {formatDate(account.bank.accessExpiresAt)}
                        </Text>
                      )
                    )}
                  </Stack>
                ) : account.lastSyncedAt ? (
                  <Text size="xs" c="dimmed" title="Link this bank again to carry on syncing from here">
                    Not linked · synced to {formatDate(account.lastSyncedAt)}
                  </Text>
                ) : (
                  <Text size="sm" c="dimmed">
                    Manual
                  </Text>
                )}
              </Table.Td>
              <Table.Td ta="right">
                <Text fw={600} c={amountColor(account.balance)}>
                  {money(account.balance, account.currency)}
                </Text>
                <BalanceCheck account={account} />
              </Table.Td>
              <Table.Td ta="right">
                {account.bank?.status === 'expired' && (
                  <Button
                    size="xs"
                    color="orange"
                    leftSection={<IconPlugConnected size={14} />}
                    onClick={() => reconnect(account.bank as NonNullable<Account['bank']>)}
                  >
                    Reconnect
                  </Button>
                )}
                {account.bank?.status === 'linked' && (
                  <Button
                    size="xs"
                    variant="light"
                    leftSection={<IconRefresh size={14} />}
                    loading={syncing.includes(account.id)}
                    onClick={() => sync.mutate(account.id)}
                  >
                    Sync
                  </Button>
                )}
              </Table.Td>
              <Table.Td w={40}>{!isUnsaved(account.id) && <AccountActions account={account} older={older} />}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {accounts.data?.length === 0 && <Text c="dimmed">No accounts yet. Link your bank or add one by hand.</Text>}

      <Modal opened={adding !== null} onClose={close} title={adding === 'cash' ? 'Add cash on hand' : 'Add account'}>
        {adding === 'cash' && (
          <Text size="sm" c="dimmed" mb="sm">
            Cash in your wallet, budgeted like any other account. Make cash machine withdrawals transfers to it, by hand or with a rule.
          </Text>
        )}
        <AddAccountForm onDone={close} preset={adding === 'cash' ? { name: 'Cash', type: 'cash' } : undefined} />
      </Modal>
    </Stack>
  );
}
