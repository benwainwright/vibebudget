import { getCurrentMonth } from '@budget/core';
import styles from '#src/pages/BudgetPage/BudgetTable/BudgetTable.module.css';
import { ScheduledPayments } from '#src/components/features/budget/ScheduledPayments/ScheduledPayments.tsx';
import { TargetProgressBar } from '#src/components/features/budget/TargetProgressBar/TargetProgressBar.tsx';
import { CashLeft } from './CashLeft.tsx';
import { CategoryLink } from './CategoryLink.tsx';
import { CategoryTarget } from './CategoryTarget.tsx';
import type { RowProperties } from './row-tools.ts';

export function CategoryDetails({ category, tools }: RowProperties) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <CategoryLink category={category} tools={tools} />
      {category.targetRule && category.targetProgress && (
        <TargetProgressBar name={category.name} rule={category.targetRule} progress={category.targetProgress} />
      )}
      <div className={styles['asked']}>
        <CategoryTarget category={category} tools={tools} />
        {tools.month === getCurrentMonth() && <CashLeft categoryId={category.id} />}
        <ScheduledPayments name={category.name} payments={category.scheduled} />
      </div>
    </div>
  );
}
