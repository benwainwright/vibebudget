import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

type SyncButtonProperties = Readonly<Pick<ReturnType<typeof usePotsPanel>, 'syncing' | 'sync'>>;

export function SyncButton({ syncing, sync }: SyncButtonProperties) {
  return (
    <div>
      <ConnectedButton size="small" loading={syncing} onClick={() => void sync()}>
        Sync pots now
      </ConnectedButton>
    </div>
  );
}
