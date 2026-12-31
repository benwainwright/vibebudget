import { useState, useSyncExternalStore } from 'react';
import { findOldestShown } from '#src/offline/heard.ts';
import { sending } from '#src/offline/sending.ts';
import { useCacheValue } from '#src/offline/useCacheValue.ts';
import { useKeptChanges } from '#src/offline/useKeptChanges.ts';
import { useIsOnline } from '#src/lib/useIsOnline.ts';
import { describeStatus } from './describe-status.ts';

export function useOfflineStatus() {
  const isOnline = useIsOnline();
  const isSending = useSyncExternalStore(sending.subscribe, sending.isSending);
  const kept = useKeptChanges();
  const figuresFrom = useCacheValue((queryClient) => (isOnline ? null : findOldestShown(queryClient)));
  const [isOpen, setIsOpen] = useState(false);
  return {
    status: describeStatus({ isOnline, isSending, kept, figuresFrom }),
    isOnline,
    isSending,
    kept,
    isOpen,
    open: () => {
      setIsOpen(true);
    },
    close: () => {
      setIsOpen(false);
    },
  };
}
