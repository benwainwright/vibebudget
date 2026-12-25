import type { PotSettings } from '@budget/core';
import { Button } from 'antd';
import { syncPots } from '../../../pot-sync/sync-pots.ts';
import type { usePotsPanel } from '../usePotsPanel.ts';

interface SyncButtonProperties extends Pick<ReturnType<typeof usePotsPanel>, 'syncing' | 'setSyncing' | 'queryClient'> {
  readonly settings: PotSettings;
}

export function SyncButton({ syncing, setSyncing, queryClient, settings }: SyncButtonProperties) {
  return (
    settings.enabled && (
      <div>
        <Button
          size="small"
          loading={syncing}
          onClick={async () => {
            setSyncing(true);
            await syncPots(queryClient);
            setSyncing(false);
          }}
        >
          Sync pots now
        </Button>
      </div>
    )
  );
}
