import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { forgetEverything, tokenStore } from '../../api/token-store.ts';
import { stopPush } from '../../lib/push.ts';
import { stopWaitingPotSync } from '../../pot-sync/schedule-pot-sync.ts';
import { useSessionEvents } from './useSessionEvents.ts';

export function useSession() {
  const [signedIn, setSignedIn] = useState(() => tokenStore.get() !== null);
  const queryClient = useQueryClient();
  const onSignedOut = useCallback(() => {
    stopWaitingPotSync(queryClient);
    queryClient.clear();
    setSignedIn(false);
  }, [queryClient]);
  const onSignedIn = useCallback(() => {
    stopWaitingPotSync(queryClient);
    void queryClient.resetQueries();
    setSignedIn(true);
  }, [queryClient]);
  useSessionEvents({ onSignedIn, onSignedOut });
  const signOut = () => {
    stopPush();
    onSignedOut();
    forgetEverything();
  };
  return { signedIn, setSignedIn, signOut };
}
