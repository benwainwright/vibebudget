import type { BudgetMonth } from '@budget/core';
import { Typography } from 'antd';
import { clsx } from 'clsx';
import { Muted } from '#src/components/Muted.tsx';
import styles from './CategorySummary.module.css';
import { summarise } from './summarise.ts';
import { SummaryLines } from './SummaryLines.tsx';

interface BudgetOverviewProperties {
  readonly budget: BudgetMonth;
}

export function BudgetOverview({ budget }: BudgetOverviewProperties) {
  const categories = budget.groups.flatMap((group) => group.categories);
  return (
    <section aria-label="Whole budget" className={clsx(styles['categorySummary'], styles['beside'])}>
      <Typography.Text strong>Whole budget</Typography.Text>
      <SummaryLines totals={summarise(categories)} income={budget.income} />
      <div className={styles['footer']}>
        <Muted small>Tick categories to add them up here.</Muted>
      </div>
    </section>
  );
}
