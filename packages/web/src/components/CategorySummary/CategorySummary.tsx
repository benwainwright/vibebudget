import { clsx } from 'clsx';
import styles from './CategorySummary.module.css';
import { SummaryHeading } from './SummaryHeading.tsx';
import { NothingTicked } from './NothingTicked.tsx';
import { SummaryLine } from './SummaryLine.tsx';
import type { BudgetCategoryLine } from '@budget/core';
import { useCategorySummary } from './useCategorySummary.ts';

export interface CategorySummaryProperties {
  readonly categories: readonly BudgetCategoryLine[];
  readonly onClear: () => void;
}

export function CategorySummary({ categories, onClear }: CategorySummaryProperties) {
  const { isBeside, leftover, assigned, activity, available, toAdd } = useCategorySummary({ categories });
  if (categories.length === 0) {
    return isBeside ? <NothingTicked /> : null;
  }
  return (
    <section aria-label="Summary" className={clsx(styles['categorySummary'], isBeside ? styles['beside'] : styles['below'])}>
      <SummaryHeading categories={categories} onClear={onClear} />
      <dl>
        <SummaryLine label="Left over from last month" amount={leftover} />
        <SummaryLine label="Assigned" amount={assigned} />
        <SummaryLine label="Activity" amount={activity} />
        <SummaryLine label="Available" amount={available} strong />
        <SummaryLine label="To add" amount={toAdd} />
      </dl>
    </section>
  );
}
