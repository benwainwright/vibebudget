import { useParams } from 'react-router';
import { useBudget } from '#src/queries/use-queries.ts';
import { usePanelMonth } from './usePanelMonth.ts';

export function usePanelCategory() {
  const { categoryId = '' } = useParams();
  const { month, fromBudget } = usePanelMonth();
  const { data: budget, error } = useBudget(month);
  const group = budget?.groups.find(({ categories }) =>
    categories.some((category) => category.id === categoryId),
  );
  const line = group?.categories.find((category) => category.id === categoryId);
  return { categoryId, month, fromBudget, budget, error, group, line };
}
