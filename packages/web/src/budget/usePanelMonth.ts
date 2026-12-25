import { useSearchParams } from 'react-router';
import { currentMonth } from '@budget/core';

export function usePanelMonth() {
  const named = useSearchParams()[0].get('month');
  return { month: named ?? currentMonth(), fromBudget: named !== null };
}
