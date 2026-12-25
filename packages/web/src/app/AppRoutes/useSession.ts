import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { forgetEverything, isTokenChange, SIGNED_OUT_EVENT, tokenStore } from '../../api/token-store.ts';
import { stopPush } from '../../lib/push.ts';
import { stopWaitingPotSync } from '../../pot-sync/schedule-pot-sync.ts';

function forgetQueries(queryClient: QueryClient) {
  stopWaitingPotSync(queryClient);
  queryClient.clear();
}

export function useSession() {
  const [signedIn, setSignedIn] = useState(() => tokenStore.get() !== null);
  const queryClient = useQueryClient();
  useEffect(() => {
    const signedOut = () => {
      forgetQueries(queryClient);
      setSignedIn(false);
    };
    const inAnotherTab = (event: StorageEvent) => {
      if (!isTokenChange(event)) return;
      if (tokenStore.get() === null) {
        signedOut();
        return;
      }
      stopWaitingPotSync(queryClient);
      void queryClient.resetQueries();
      setSignedIn(true);
    };
    addEventListener(SIGNED_OUT_EVENT, signedOut);
    addEventListener('storage', inAnotherTab);
    return () => {
      removeEventListener(SIGNED_OUT_EVENT, signedOut);
      removeEventListener('storage', inAnotherTab);
    };
  }, [queryClient]);
  const signOut = () => {
    stopPush();
    forgetQueries(queryClient);
    forgetEverything();
    setSignedIn(false);
  };
  return { signedIn, setSignedIn, signOut };
}
