import { useSearchParams } from 'react-router';
import { getCurrentMonth } from '@budget/core';

export function usePanelMonth() {
  const named = useSearchParams()[0].get('month');
  return { month: named ?? getCurrentMonth(), fromBudget: named !== null };
}
