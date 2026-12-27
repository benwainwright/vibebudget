import { useAccounts, useBankStatus, useMe } from '#src/queries/use-queries.ts';
import { useNavigate } from 'react-router';
import { useState } from 'react';
import { useSyncAccount, useSyncingAccounts } from '#src/queries/useSyncAccount.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useAccountsPage() {
  const isNarrow = !useIsAtLeast('laptop');
  const accounts = useAccounts();
  const isMonzoEnabled = useBankStatus().data?.enabled;
  const ownMonzoClient = useMe().data?.ownMonzoClient;
  const isLinkable = isMonzoEnabled === true || ownMonzoClient === false;
  const isServerWithoutMonzo = isMonzoEnabled === false && ownMonzoClient === null;
  const navigate = useNavigate();
  const [adding, setAdding] = useState<'account' | 'cash' | null>(null);
  const close = () => {
    setAdding(null);
  };
  const sync = useSyncAccount();
  const syncing = useSyncingAccounts();
  const isExpired = (accounts.data ?? []).some((account) => account.bank?.status === 'expired');
  const isLinked = (accounts.data ?? []).some((account) => Boolean(account.bank));
  return { isLinked, isNarrow, accounts, isLinkable, isServerWithoutMonzo, navigate, adding, setAdding, close, sync, syncing, isExpired };
}
