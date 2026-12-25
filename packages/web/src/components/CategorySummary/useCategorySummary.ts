import { Grid } from 'antd';
import { summarise } from './summarise.ts';
import { type CategorySummaryProperties } from './CategorySummary.tsx';

export function useCategorySummary({ categories }: Pick<CategorySummaryProperties, 'categories'>) {
  const isBeside = Grid.useBreakpoint().xl === true;
  const { leftover, assigned, activity, available, toAdd } = summarise(categories);
  return { isBeside, leftover, assigned, activity, available, toAdd };
}
