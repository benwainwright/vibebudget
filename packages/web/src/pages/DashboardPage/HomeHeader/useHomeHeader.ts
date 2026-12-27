import { useNavigate } from 'react-router';
import { usePanelState } from '#src/components/core/SlideIn/usePanelRoute.ts';
import { useCanAdd } from '#src/components/domain/transactions/useCanAdd.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useHomeHeader() {
  const navigate = useNavigate();
  const panel = usePanelState();
  return {
    isWide: useIsAtLeast('md'),
    canAdd: useCanAdd(),
    addTransaction: () => {
      void navigate('/add', { state: panel });
    },
  };
}
