import { Grid } from 'antd';
import { useNavigate } from 'react-router';
import { usePanelState } from '../../../components/SlideIn/usePanelRoute.ts';

export function useHomeHeader() {
  const navigate = useNavigate();
  const panel = usePanelState();
  return {
    isWide: Grid.useBreakpoint().md !== false,
    addTransaction: () => {
      void navigate('/add', { state: panel });
    },
  };
}
