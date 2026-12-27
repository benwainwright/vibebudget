import { usePots } from '#src/queries/use-queries.ts';
import { useSavePotSettings } from '#src/queries/useSavePotSettings.ts';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { syncPots } from '#src/pot-sync/sync-pots.ts';

export function usePotsPanel() {
  const status = usePots();
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const save = useSavePotSettings();
  const sync = async () => {
    setSyncing(true);
    await syncPots(queryClient);
    setSyncing(false);
  };
  return { status, syncing, sync, save };
}
