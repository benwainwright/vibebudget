import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { forgetEverything } from '#src/api/forget-everything.ts';
import { tokenStore } from '#src/api/token-store.ts';
import { stopPush } from '#src/lib/push.ts';
import { keptChanges } from '#src/offline/kept-changes.ts';
import { useConnection } from '#src/offline/useConnection.ts';
import { stopWaitingPotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { useSessionEvents } from './useSessionEvents.ts';

export function useSession() {
  const [signedIn, setSignedIn] = useState(() => tokenStore.get() !== null);
  const queryClient = useQueryClient();
  const onSignedOut = () => {
    stopWaitingPotSync(queryClient);
    queryClient.clear();
    setSignedIn(false);
  };
  const onSignedIn = () => {
    stopWaitingPotSync(queryClient);
    void queryClient.resetQueries();
    setSignedIn(true);
  };
  useSessionEvents({ onSignedIn, onSignedOut });
  useConnection(signedIn);
  const signOut = () => {
    stopPush();
    keptChanges.forget();
    onSignedOut();
    forgetEverything();
  };
  return { signedIn, setSignedIn, signOut };
}
