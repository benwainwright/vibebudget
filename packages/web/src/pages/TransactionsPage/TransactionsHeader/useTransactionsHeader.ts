import type { Account } from '@budget/core';
import { useNavigate } from 'react-router';
import { usePanelState } from '#src/components/SlideIn/usePanelRoute.ts';
import { useAccounts } from '#src/queries/use-queries.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useTransactionsHeader(account: Account | undefined) {
  const navigate = useNavigate();
  const panel = usePanelState();
  const isWide = useIsAtLeast('md');
  const { data: accounts = [] } = useAccounts();
  const add = () => {
    void navigate(account ? `/add?account=${account.id}` : '/add', { state: panel });
  };
  return { canAdd: isWide && accounts.length > 0, add };
}
