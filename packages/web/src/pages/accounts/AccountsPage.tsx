import { type Account } from '@budget/core';
import { ApiOutlined, BankOutlined, PlusOutlined, SyncOutlined, WalletOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Grid, Modal, Table, Tag } from 'antd';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { isUnsaved } from '../../cache.ts';
import { useAccounts, useBankStatus, useSyncAccount, useSyncingAccounts } from '../../queries.ts';
import { Amount, Muted, PageHeader, rowTestId } from '../../ui.tsx';
import { TYPE_LABELS, AddAccountForm } from './AccountForms.tsx';
import { reconnect, BalanceCheck, AccountActions, BankStatus } from './AccountActions.tsx';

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
