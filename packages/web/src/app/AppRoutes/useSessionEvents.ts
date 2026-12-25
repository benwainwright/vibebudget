import { useEffect } from 'react';
import { isTokenChange, SIGNED_OUT_EVENT, tokenStore } from '../../api/token-store.ts';

interface SessionEvents {
  readonly onSignedIn: () => void;
  readonly onSignedOut: () => void;
}

export function useSessionEvents({ onSignedIn, onSignedOut }: SessionEvents) {
  useEffect(() => {
    const inAnotherTab = (event: StorageEvent) => {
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
    addEventListener('storage', inAnotherTab);
    return () => {
      removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
      removeEventListener('storage', inAnotherTab);
    };
  }, [onSignedIn, onSignedOut]);
}
