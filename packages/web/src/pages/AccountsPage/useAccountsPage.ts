import { Grid } from 'antd';
import { useAccounts, useBankStatus } from '../../queries/use-queries.ts';
import { useNavigate } from 'react-router';
import { useState } from 'react';
import { useSyncAccount, useSyncingAccounts } from '../../queries/useSyncAccount.ts';

export function useAccountsPage() {
  const isNarrow = Grid.useBreakpoint().sm === false;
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
