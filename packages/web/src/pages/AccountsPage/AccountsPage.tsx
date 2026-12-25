import { AddPanel } from './AddPanel/AddPanel.tsx';
import { AccountName } from './AccountName/AccountName.tsx';
import { AddButtons } from './AddButtons/AddButtons.tsx';
import { Button, Flex, Alert, Table } from 'antd';

import { type Account, definedOnly } from '@budget/core';
import { ApiOutlined, SyncOutlined } from '@ant-design/icons';
import { wasSentToMonzo } from '../../lib/sent-to-monzo.ts';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { rowTestId } from '../../lib/row-test-id.ts';

import { BankStatus } from './BankStatus/BankStatus.tsx';
import { Amount } from '../../components/Amount/Amount.tsx';
import { BalanceCheck } from './BalanceCheck/BalanceCheck.tsx';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { AccountActions } from './AccountActions/AccountActions.tsx';

import { useAccountsPage } from './useAccountsPage.ts';

export function AccountsPage() {
  const { isNarrow, accounts, bank, navigate, adding, setAdding, close, sync, syncing, isExpired } = useAccountsPage();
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
      <PageHeader title="Accounts" extra={<AddButtons setAdding={setAdding} navigate={navigate} bank={bank} />} />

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
            render: (_item, account) => <AccountName isNarrow={isNarrow} account={account} />,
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

      <AddPanel adding={adding} close={close} />
    </Flex>
  );
}
