import type { Account } from '@budget/core';
import { Grid } from 'antd';
import { useNavigate } from 'react-router';
import { usePanelState } from '../../../components/SlideIn/usePanelRoute.ts';
import { useAccounts } from '../../../queries/use-queries.ts';

export function useTransactionsHeader(account: Account | undefined) {
  const navigate = useNavigate();
  const panel = usePanelState();
  const isWide = Grid.useBreakpoint().md !== false;
  const { data: accounts = [] } = useAccounts();
  const add = () => {
    void navigate(account ? `/add?account=${account.id}` : '/add', { state: panel });
  };
  return { canAdd: isWide && accounts.length > 0, add };
}
