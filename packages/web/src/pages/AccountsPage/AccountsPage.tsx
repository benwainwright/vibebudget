import { Grid, Button, Flex, Alert, Table, Tag } from 'antd';
import { useAccounts, useBankStatus } from '../../queries/use-queries.ts';
import { useNavigate, Link } from 'react-router';
import { useState } from 'react';
import { useSyncAccount, useSyncingAccounts } from '../../queries/useSyncAccount.ts';
import { type Account, definedOnly } from '@budget/core';
import { ApiOutlined, SyncOutlined, WalletOutlined, PlusOutlined, BankOutlined } from '@ant-design/icons';
import { wasSentToMonzo } from '../../lib/sent-to-monzo.ts';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { rowTestId } from '../../lib/row-test-id.ts';
import { Muted } from '../../components/Muted/Muted.tsx';
import { TYPE_LABELS } from './account-types.ts';
import { BankStatus } from './BankStatus/BankStatus.tsx';
import { Amount } from '../../components/Amount/Amount.tsx';
import { BalanceCheck } from './BalanceCheck/BalanceCheck.tsx';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { AccountActions } from './AccountActions/AccountActions.tsx';
import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import { AddAccountForm } from './AddAccountForm/AddAccountForm.tsx';

export function AccountsPage() {
  const isNarrow = Grid.useBreakpoint().sm === false;
  const accounts = useAccounts();
  const bank = useBankStatus();
  const navigate = useNavigate();
  const [adding, setAdding] = useState<'account' | 'cash' | null>(null);
  const close = () => {
    setAdding(null);
  };
  const sync = useSyncAccount();
  const syncing = useSyncingAccounts();
  const isExpired = (accounts.data ?? []).some((account) => account.bank?.status === 'expired');
  const syncButtons = (account: Account) => (
    <>
      {account.bank?.status === 'expired' && (
        <Button size="small" type="primary" icon={<ApiOutlined aria-hidden />} onClick={wasSentToMonzo}>
          Reconnect
        </Button>
      )}
      {account.bank?.status === 'linked' && (
        <Button
          size="small"
          icon={<SyncOutlined aria-hidden spin={syncing.includes(account.id)} />}
          disabled={syncing.includes(account.id)}
          data-loading={syncing.includes(account.id) || undefined}
          onClick={() => {
            sync.mutate(account.id);
          }}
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
            <Button
              icon={<WalletOutlined aria-hidden />}
              onClick={() => {
                setAdding('cash');
              }}
            >
              Add cash
            </Button>
            <Button
              icon={<PlusOutlined aria-hidden />}
              onClick={() => {
                setAdding('account');
              }}
            >
              Add account
            </Button>
            <Button
              type="primary"
              icon={<BankOutlined aria-hidden />}
              onClick={() => navigate('/accounts/link')}
              disabled={!bank.data?.enabled}
            >
              Link Monzo
            </Button>
          </>
        }
      />

      {bank.data && !bank.data.enabled && (
        <Alert type="info" title="Syncing with Monzo is off. Set MONZO_CLIENT_ID and MONZO_CLIENT_SECRET on the server to link it." />
      )}
      {isExpired && (
        <Alert
          type="warning"
          title="Access to Monzo has lapsed"
          description="Monzo stopped sharing data, so it isn’t syncing. Press Reconnect next to the account and approve access again."
        />
      )}
      {accounts.error && <Alert type="error" title={accounts.error.message} />}

      <Table<Account>
        {...definedOnly({ scroll: isNarrow ? undefined : { x: 'max-content' } })}
        rowKey="id"
        dataSource={(accounts.data ?? []).filter((account) => !account.pot)}
        loading={accounts.isPending}
        pagination={false}
        onRow={rowTestId((account) => `account-${account.name}`)}
        locale={{ emptyText: accounts.data ? 'No accounts yet. Link Monzo or add one by hand.' : ' ' }}
        columns={[
          {
            title: 'Account',
            key: 'account',
            render: (_item, account) => (
              <>
                <Link to={`/transactions?accountId=${account.id}`}>{account.name}</Link>
                <Flex gap={4} align="center" wrap>
                  <Muted small>{TYPE_LABELS[account.type]}</Muted>
                  {!account.onBudget && <Tag>Tracking</Tag>}
                  {account.closed && <Tag>Closed</Tag>}
                  {account.hidden && <Tag>Hidden</Tag>}
                </Flex>
                {isNarrow && (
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
            render: (_item, account) => <BankStatus account={account} />,
          },
          {
            title: 'Balance',
            key: 'balance',
            align: 'right',
            render: (_item, account) => (
              <>
                <Amount value={account.balance} currency={account.currency} strong />
                <BalanceCheck account={account} />
                {isNarrow && <div style={{ marginTop: 4 }}>{syncButtons(account)}</div>}
              </>
            ),
          },
          {
            key: 'sync',
            align: 'right',
            responsive: ['sm'],
            render: (_item, account) => syncButtons(account),
          },
          {
            key: 'actions',
            width: 48,
            render: (_item, account) => !isUnsaved(account.id) && <AccountActions account={account} />,
          },
        ]}
      />

      <SlideIn open={adding !== null} onClose={close} title={adding === 'cash' ? 'Add cash on hand' : 'Add account'}>
        {adding === 'cash' && (
          <div style={{ marginBottom: 12 }}>
            <Muted>
              Cash in your wallet, budgeted like any other account. Make cash machine withdrawals transfers to it, by hand or with a rule.
            </Muted>
          </div>
        )}
        <AddAccountForm onDone={close} preset={adding === 'cash' ? { name: 'Cash', type: 'cash' } : undefined} />
      </SlideIn>
    </Flex>
  );
}
