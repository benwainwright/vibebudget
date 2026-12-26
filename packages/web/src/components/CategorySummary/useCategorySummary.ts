import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { summarise } from './summarise.ts';
import { type CategorySummaryProperties } from './CategorySummary.tsx';

export function useCategorySummary({ categories }: Pick<CategorySummaryProperties, 'categories'>) {
  const isBeside = useIsAtLeast('xxl');
  return { isBeside, totals: summarise(categories) };
}
