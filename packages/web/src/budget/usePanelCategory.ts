import { useParams } from 'react-router';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { useBudget } from '#src/queries/use-queries.ts';
import { usePanelMonth } from './usePanelMonth.ts';

export function usePanelCategory() {
  const { categoryId = '' } = useParams();
  const { month } = usePanelMonth();
  const loaded = useBudget(month);
  const budget = loaded.data;
  const group = budget?.groups.find(({ categories }) => categories.some((category) => category.id === categoryId));
  const line = group?.categories.find((category) => category.id === categoryId);
  return { categoryId, month, budget, error: findLoadError(loaded), group, line };
}
