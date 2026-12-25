import { Button } from 'antd';
import type { usePotsPanel } from './usePotsPanel.ts';

type SyncButtonProperties = Readonly<Pick<ReturnType<typeof usePotsPanel>, 'syncing' | 'sync'>>;

export function SyncButton({ syncing, sync }: SyncButtonProperties) {
  return (
    <div>
      <Button size="small" loading={syncing} onClick={() => void sync()}>
        Sync pots now
      </Button>
    </div>
  );
}
