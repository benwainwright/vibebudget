import { useLocation, Navigate } from 'react-router';

export function OldAutoBudgetPage() {
  const parameters = new URLSearchParams(useLocation().search);
  parameters.set('show', 'auto');
  return <Navigate to={`/history?${parameters}`} replace />;
}
