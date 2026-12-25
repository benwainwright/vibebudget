import { useState } from 'react';
import type { AccountActionsProperties } from './AccountActions.tsx';
import { useAccountChanges } from './useAccountChanges.ts';

export function useAccountActions({ account }: AccountActionsProperties) {
  type Panel = 'unlink' | 'delete' | 'edit' | 'statement';
  const [confirming, setConfirming] = useState<Panel | null>(null);
  const { hide, unlink, remove } = useAccountChanges(account);
  const choose = (item: Panel | 'hide') => {
    if (item === 'hide') {
      hide.mutate({ hidden: !account.hidden });
    } else {
      setConfirming(item);
    }
  };
  return { confirming, setConfirming, choose, unlink, remove };
}
