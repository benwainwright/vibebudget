import { useEffect } from 'react';
import { isTokenChange, SIGNED_OUT_EVENT, tokenStore } from '#src/api/token-store.ts';

interface SessionEvents {
  readonly onSignedIn: () => void;
  readonly onSignedOut: () => void;
}

export function useSessionEvents({ onSignedIn, onSignedOut }: SessionEvents) {
  useEffect(() => {
    const handleAnotherTab = (event: StorageEvent) => {
      if (!isTokenChange(event)) {
        return;
      }
      if (tokenStore.get() === null) {
        onSignedOut();
      } else {
        onSignedIn();
      }
    };
    addEventListener(SIGNED_OUT_EVENT, onSignedOut);
    addEventListener('storage', handleAnotherTab);
    return () => {
      removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
      removeEventListener('storage', handleAnotherTab);
    };
  }, [onSignedIn, onSignedOut]);
}
