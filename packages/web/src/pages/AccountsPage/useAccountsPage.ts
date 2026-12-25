import { useAccounts, useBankStatus } from '#src/queries/use-queries.ts';
import { useNavigate } from 'react-router';
import { useState } from 'react';
import { useSyncAccount, useSyncingAccounts } from '#src/queries/useSyncAccount.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useAccountsPage() {
  const isNarrow = !useIsAtLeast('sm');
  const accounts = useAccounts();
  const bank = useBankStatus();
  const navigate = useNavigate();
  const [adding, setAdding] = useState<'account' | 'cash' | null>(null);
  const close = () => {
    setAdding(null);
  };
  const sync = useSyncAccount();
  const syncing = useSyncingAccounts();
  const isExpired = (accounts.data ?? []).some((account) => account.bank?.status === 'expired');
  return { isNarrow, accounts, bank, navigate, adding, setAdding, close, sync, syncing, isExpired };
}
