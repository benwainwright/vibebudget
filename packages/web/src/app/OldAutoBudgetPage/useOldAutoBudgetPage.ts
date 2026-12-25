import { useLocation } from 'react-router';

export function useOldAutoBudgetPage() {
  const parameters = new URLSearchParams(useLocation().search);
  parameters.set('show', 'auto');
  return { parameters };
}
