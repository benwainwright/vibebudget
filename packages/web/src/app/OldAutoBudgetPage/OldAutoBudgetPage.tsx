import { Navigate } from 'react-router';
import { useOldAutoBudgetPage } from './useOldAutoBudgetPage.ts';

export function OldAutoBudgetPage() {
  const { parameters } = useOldAutoBudgetPage();
  return <Navigate to={`/history?${parameters}`} replace />;
}
