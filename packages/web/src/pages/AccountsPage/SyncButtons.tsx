import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { ApiOutlined, SyncOutlined } from '@ant-design/icons';
import type { Account } from '@budget/core';
import { Button } from 'antd';
import { wasSentToMonzo } from '#src/lib/sent-to-monzo.ts';
import type { useAccountsPage } from './useAccountsPage.ts';

interface SyncButtonsProperties extends Pick<
  ReturnType<typeof useAccountsPage>,
  'sync' | 'syncing'
> {
  readonly account: Account;
}

export function SyncButtons({ account, sync, syncing }: Readonly<SyncButtonsProperties>) {
  const isSyncing = syncing.includes(account.id);
  return (
    <>
      {account.bank?.status === 'expired' && (
        <Button
          size="small"
          type="primary"
          icon={<ApiOutlined aria-hidden />}
          onClick={() => void wasSentToMonzo()}
        >
          Reconnect
          <SpokenOnly> {account.name}</SpokenOnly>
        </Button>
      )}
      {account.bank?.status === 'linked' && (
        <Button
          size="small"
          icon={<SyncOutlined aria-hidden spin={isSyncing} />}
          disabled={isSyncing}
          data-loading={isSyncing || undefined}
          onClick={() => {
            sync.mutate(account.id);
          }}
        >
          Sync
          <SpokenOnly> {account.name}</SpokenOnly>
        </Button>
      )}
    </>
  );
}
