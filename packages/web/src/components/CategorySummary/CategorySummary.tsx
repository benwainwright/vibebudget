import { clsx } from 'clsx';
import type { BudgetCategoryLine, BudgetMonth } from '@budget/core';
import { BudgetOverview } from './BudgetOverview.tsx';
import styles from './CategorySummary.module.css';
import { SummaryHeading } from './SummaryHeading.tsx';
import { SummaryLines } from './SummaryLines.tsx';
import { SummaryResets } from './SummaryResets/SummaryResets.tsx';
import { useCategorySummary } from './useCategorySummary.ts';

export interface CategorySummaryProperties {
  readonly budget: BudgetMonth;
  readonly categories: readonly BudgetCategoryLine[];
  readonly onClear: () => void;
}

export function CategorySummary({ budget, categories, onClear }: CategorySummaryProperties) {
  const { isBeside, totals } = useCategorySummary({ categories });
  if (categories.length === 0) {
    return isBeside ? <BudgetOverview budget={budget} /> : null;
  }
  return (
    <section data-hides-add aria-label="Summary" className={clsx(styles['categorySummary'], isBeside ? styles['beside'] : styles['below'])}>
      <SummaryHeading categories={categories} onClear={onClear} />
      <SummaryLines totals={totals} />
      <div className={styles['footer']}>
        <SummaryResets month={budget.month} categories={categories} overfunded={totals.overfunded} />
      </div>
    </section>
  );
}
