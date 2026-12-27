import { useNavigate } from 'react-router';
import { usePanelState } from '#src/components/core/SlideIn/usePanelRoute.ts';
import type { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';
import { useCanAdd } from '#src/components/domain/transactions/useCanAdd.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { useAccountTitle } from './useAccountTitle.ts';

export function useTransactionsHeader(shown: ReturnType<typeof useShownAccount>) {
  const navigate = useNavigate();
  const panel = usePanelState();
  const isWide = useIsAtLeast('md');
  const title = useAccountTitle(shown);
  const { account } = shown;
  const add = () => {
    void navigate(account ? `/add?account=${account.id}` : '/add', { state: panel });
  };
  return { title, isWide, canAdd: useCanAdd(), add };
}
