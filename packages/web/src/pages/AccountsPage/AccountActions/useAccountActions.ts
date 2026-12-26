import { isAnyOf } from '@budget/core';
import { useState } from 'react';
import type { AccountActionsProperties } from './AccountActions.tsx';
import { useAccountChanges } from './useAccountChanges.ts';

const PANELS = ['unlink', 'delete', 'edit', 'statement'] as const;

export function useAccountActions({ account }: AccountActionsProperties) {
  const [confirming, setConfirming] = useState<(typeof PANELS)[number] | null>(null);
  const { hide, unlink, remove } = useAccountChanges(account);
  const choose = (item: string) => {
    if (isAnyOf(PANELS, item)) {
      setConfirming(item);
    } else {
      hide.mutate({ hidden: !account.hidden });
    }
  };
  return { confirming, setConfirming, choose, unlink, remove };
}
