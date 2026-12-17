import { ACCOUNT_TYPES, type Account, type AccountType } from '@budget/core';
import {
  ApiOutlined,
  BankOutlined,
  DeleteOutlined,
  DisconnectOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  MergeCellsOutlined,
  MoreOutlined,
  PlusOutlined,
  SyncOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { Alert, Button, Dropdown, Flex, Grid, Modal, Table, Tag, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { client, unwrap } from '../api.ts';
import { money, parseMoneyInput } from '../format.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { isUnsaved, tempId, updateList } from '../cache.ts';
import { useAccounts, useBankStatus, useOptimistic, useSyncAccount, useSyncingAccounts } from '../queries.ts';
import { Amount, Muted, PageHeader, rowTestId, SelectField, SwitchField, TextField } from '../ui.tsx';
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
          pot: null,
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
      <Flex vertical gap={16}>
        <TextField label="Account name" value={name} onChange={setName} required />
        <SelectField
          label="Type"
          options={ACCOUNT_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))}
          value={type}
          onChange={(value) => setType(value as AccountType)}
        />
        <TextField
          label="Current balance"
          description={
            type === 'credit'
              ? 'What you owe on the card now, as a negative amount such as -250.00.'
              : 'Money in this account now. It becomes Ready to Assign.'
          }
          value={balance}
          onChange={setBalance}
        />
        <SwitchField
          label="Include in budget"
          description="Turn off for tracking accounts such as pensions or investments."
          checked={onBudget}
          onChange={setOnBudget}
        />
        <Button type="primary" htmlType="submit">
          Add account
        </Button>
      </Flex>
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
      <Flex vertical gap={16}>
        <TextField label="Account name" value={name} onChange={setName} required />
        <SelectField
          label="Type"
          options={ACCOUNT_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))}
          value={type}
          onChange={(value) => setType(value as AccountType)}
        />
        <SwitchField
          label="Include in budget"
          description="Turn off for tracking accounts such as pensions or investments. Its money then leaves Ready to Assign."
          checked={onBudget}
          onChange={setOnBudget}
        />
        <SwitchField
          label="Closed"
          description="A closed account stops syncing and leaves the sidebar. Its transactions stay."
          checked={closed}
          onChange={setClosed}
        />
        <Button type="primary" htmlType="submit">
          Save
        </Button>
      </Flex>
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
    <Flex vertical gap={2} align="flex-end" data-testid="balance-check">
      <Typography.Text type="warning" style={{ fontSize: 12 }} title="Transactions may be missing, deleted, or not yet sent by the bank">
        Bank says {money(account.bankBalance, account.currency)}
      </Typography.Text>
      <Button
        size="small"
        type="link"
        title="Adds a balance adjustment today, which goes to or comes out of Ready to Assign"
        onClick={() => reconcile.mutate(account.id)}
      >
        Match bank
      </Button>
    </Flex>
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
    <Flex vertical gap={16}>
      <Typography.Text>
        Use this bank link for an account you already have, such as one you imported. That account keeps its history and syncs on from where
        it left off. {account.name} and the transactions it just brought in are deleted, so nothing is counted twice.
      </Typography.Text>
      <SelectField
        label="Account to keep"
        options={older.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
        value={target}
        onChange={setTarget}
      />
      <Flex justify="end" gap={8}>
        <Button onClick={onDone}>Cancel</Button>
        <Button type="primary" disabled={target === null} loading={combine.isPending} onClick={() => combine.mutate(target as string)}>
          Combine
        </Button>
      </Flex>
    </Flex>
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
      <Dropdown
        trigger={['click']}
        placement="bottomRight"
        menu={{
          items: [
            { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit account', onClick: () => setConfirming('edit') },
            ...(account.bank && older.length > 0
              ? [
                  {
                    key: 'combine',
                    icon: <MergeCellsOutlined aria-hidden />,
                    label: 'Combine with an older copy',
                    onClick: () => setConfirming('combine'),
                  },
                ]
              : []),
            {
              key: 'hide',
              icon: account.hidden ? <EyeOutlined aria-hidden /> : <EyeInvisibleOutlined aria-hidden />,
              label: account.hidden ? 'Show in sidebar' : 'Hide from sidebar',
              onClick: () => hide.mutate(!account.hidden),
            },
            ...(account.bank
              ? [
                  {
                    key: 'unlink',
                    icon: <DisconnectOutlined aria-hidden />,
                    label: `Unlink from ${account.bank.institutionName}`,
                    onClick: () => setConfirming('unlink'),
                  },
                ]
              : []),
            {
              key: 'delete',
              icon: <DeleteOutlined aria-hidden />,
              danger: true,
              label: 'Delete account',
              onClick: () => setConfirming('delete'),
            },
          ],
        }}
      >
        <Button type="text" icon={<MoreOutlined aria-hidden />} aria-label={`More for ${account.name}`} />
      </Dropdown>
      <Modal
        open={confirming === 'combine'}
        onCancel={() => setConfirming(null)}
        title={`Combine ${account.name}`}
        footer={null}
        destroyOnHidden
      >
        <CombineForm account={account} older={older} onDone={() => setConfirming(null)} />
      </Modal>
      <Modal open={confirming === 'edit'} onCancel={() => setConfirming(null)} title={`Edit ${account.name}`} footer={null} destroyOnHidden>
        <EditAccountForm account={account} onDone={() => setConfirming(null)} />
      </Modal>
      <Modal
        open={confirming === 'unlink' || confirming === 'delete'}
        onCancel={() => setConfirming(null)}
        title={confirming === 'unlink' ? `Unlink ${account.name}?` : `Delete ${account.name}?`}
        destroyOnHidden
        footer={[
          <Button key="cancel" onClick={() => setConfirming(null)}>
            Cancel
          </Button>,
          <Button key="confirm" type="primary" danger={confirming === 'delete'} onClick={confirm}>
            {confirming === 'unlink' ? 'Unlink' : 'Delete'}
          </Button>,
        ]}
      >
        <Typography.Text>
          {confirming === 'unlink'
            ? 'It stops syncing and the app forgets its bank access. The account and its transactions stay, as a manual account. Linking the same bank account again picks it back up.'
            : 'The account and all its transactions are deleted, which changes your budget. This can’t be undone.'}
        </Typography.Text>
      </Modal>
    </>
  );
}

/** Which bank an account syncs from, and when it last did, or that it's kept by hand. */
function BankStatus({ account }: { account: Account }) {
  return account.bank ? (
    <Flex vertical align="flex-start">
      <Typography.Text>{account.bank.institutionName}</Typography.Text>
      <Muted small>
        {account.bank.lastSyncedAt ? `Synced ${new Date(account.bank.lastSyncedAt).toLocaleString('en-GB')}` : 'Not synced yet'}
      </Muted>
      {account.bank.status === 'expired' ? (
        <Tag color="orange">Reconnect needed</Tag>
      ) : (
        account.bank.accessExpiresAt && <Muted small>Reconnect by {formatDate(account.bank.accessExpiresAt)}</Muted>
      )}
    </Flex>
  ) : account.lastSyncedAt ? (
    <span title="Link this bank again to carry on syncing from here">
      <Muted small>Not linked · synced to {formatDate(account.lastSyncedAt)}</Muted>
    </span>
  ) : (
    <Muted>Manual</Muted>
  );
}

export function AccountsPage() {
  // On a phone the bank and sync columns fold into the account and balance ones.
  const narrow = Grid.useBreakpoint().sm === false;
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
  const syncButtons = (account: Account) => (
    <>
      {account.bank?.status === 'expired' && (
        <Button
          size="small"
          type="primary"
          icon={<ApiOutlined aria-hidden />}
          onClick={() => reconnect(account.bank as NonNullable<Account['bank']>)}
        >
          Reconnect
        </Button>
      )}
      {account.bank?.status === 'linked' && (
        // The icon spins rather than antd's loading state, which would add "loading" to the button's name.
        <Button
          size="small"
          icon={<SyncOutlined aria-hidden spin={syncing.includes(account.id)} />}
          disabled={syncing.includes(account.id)}
          data-loading={syncing.includes(account.id) || undefined}
          onClick={() => sync.mutate(account.id)}
        >
          Sync
        </Button>
      )}
    </>
  );

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Accounts"
        extra={
          <>
            <Button icon={<WalletOutlined aria-hidden />} onClick={() => setAdding('cash')}>
              Add cash
            </Button>
            <Button icon={<PlusOutlined aria-hidden />} onClick={() => setAdding('account')}>
              Add account
            </Button>
            <Button
              type="primary"
              icon={<BankOutlined aria-hidden />}
              onClick={() => navigate('/accounts/link')}
              disabled={!bank.data?.enabled}
            >
              Link bank account
            </Button>
          </>
        }
      />

      {bank.data && !bank.data.enabled && (
        <Alert
          type="info"
          title="Bank syncing is off. Set MONZO_CLIENT_ID and MONZO_CLIENT_SECRET (or ENABLE_BANKING_APPLICATION_ID and ENABLE_BANKING_PRIVATE_KEY) on the server to link banks."
        />
      )}
      {expired.length > 0 && (
        <Alert
          type="warning"
          title="Bank access has lapsed"
          description={`${expired.join(' and ')} stopped sharing data, so ${expired.length === 1 ? 'it isn’t' : 'they aren’t'} syncing. Press Reconnect next to the account and approve access again.`}
        />
      )}
      {accounts.error && <Alert type="error" title={accounts.error.message} />}

      <Table<Account>
        scroll={narrow ? undefined : { x: 'max-content' }}
        rowKey="id"
        // Pots are accounts too, but they're listed under their account in the sidebar, not here.
        dataSource={(accounts.data ?? []).filter((account) => !account.pot)}
        loading={accounts.isPending}
        pagination={false}
        onRow={rowTestId((account) => `account-${account.name}`)}
        locale={{ emptyText: accounts.data ? 'No accounts yet. Link your bank or add one by hand.' : ' ' }}
        columns={[
          {
            title: 'Account',
            key: 'account',
            render: (_, account) => (
              <>
                <Link to={`/transactions?accountId=${account.id}`}>{account.name}</Link>
                <Flex gap={4} align="center" wrap>
                  <Muted small>{TYPE_LABELS[account.type]}</Muted>
                  {!account.onBudget && <Tag>Tracking</Tag>}
                  {account.closed && <Tag>Closed</Tag>}
                  {account.hidden && <Tag>Hidden</Tag>}
                </Flex>
                {narrow && (
                  <div style={{ marginTop: 4 }}>
                    <BankStatus account={account} />
                  </div>
                )}
              </>
            ),
          },
          {
            title: 'Bank',
            key: 'bank',
            responsive: ['sm'],
            render: (_, account) => <BankStatus account={account} />,
          },
          {
            title: 'Balance',
            key: 'balance',
            align: 'right',
            render: (_, account) => (
              <>
                <Amount value={account.balance} currency={account.currency} strong />
                <BalanceCheck account={account} />
                {narrow && <div style={{ marginTop: 4 }}>{syncButtons(account)}</div>}
              </>
            ),
          },
          {
            key: 'sync',
            align: 'right',
            responsive: ['sm'],
            render: (_, account) => syncButtons(account),
          },
          {
            key: 'actions',
            width: 48,
            render: (_, account) => !isUnsaved(account.id) && <AccountActions account={account} older={older} />,
          },
        ]}
      />

      <Modal
        open={adding !== null}
        onCancel={close}
        title={adding === 'cash' ? 'Add cash on hand' : 'Add account'}
        footer={null}
        destroyOnHidden
      >
        {adding === 'cash' && (
          <div style={{ marginBottom: 12 }}>
            <Muted>
              Cash in your wallet, budgeted like any other account. Make cash machine withdrawals transfers to it, by hand or with a rule.
            </Muted>
          </div>
        )}
        <AddAccountForm onDone={close} preset={adding === 'cash' ? { name: 'Cash', type: 'cash' } : undefined} />
      </Modal>
    </Flex>
  );
}
