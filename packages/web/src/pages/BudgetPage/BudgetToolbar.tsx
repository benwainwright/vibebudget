import type { BudgetMonth, Month } from '@budget/core';
import { ArrangeButton } from './ArrangeButton.tsx';
import styles from './BudgetView.module.css';
import { BudgetWarnings } from './BudgetWarnings/BudgetWarnings.tsx';
import { CategorySearch } from './CategorySearch.tsx';
import { FundedButton } from './FundedButton.tsx';
import type { BudgetView } from './useBudgetView.ts';

interface BudgetToolbarProperties {
  readonly month: Month;
  readonly budget: BudgetMonth;
  readonly view: BudgetView;
}

export function BudgetToolbar({ month, budget, view }: BudgetToolbarProperties) {
  return (
    <div className={styles['toolbar']}>
      {view.hasVisible && (
        <div className={styles['search']}>
          <CategorySearch found={view.found.flatMap((group) => group.categories).length} search={view.search} setSearch={view.setSearch} />
          <FundedButton {...view} />
          <ArrangeButton {...view} />
        </div>
      )}
      <BudgetWarnings month={month} budget={budget} />
    </div>
  );
}
