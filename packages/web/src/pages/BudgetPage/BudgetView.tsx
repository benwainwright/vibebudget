import styles from '#src/components/features/budget/CategorySummary/CategorySummary.module.css';
import toolbar from './BudgetView.module.css';
import type { BudgetMonth, Month } from '@budget/core';
import { Flex } from 'antd';
import { clsx } from 'clsx';
import { CategoryEditor } from '#src/components/features/budget/CategoryEditor/CategoryEditor.tsx';
import { CategorySummary } from '#src/components/features/budget/CategorySummary/CategorySummary.tsx';
import { DrawnAfter } from '#src/components/core/FirstRows/DrawnAfter.tsx';
import { GuideLink } from '#src/components/domain/help/GuideLink.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { BudgetTable } from './BudgetTable/BudgetTable.tsx';
import { BudgetToolbar } from './BudgetToolbar.tsx';
import { EditButtons } from './EditButtons.tsx';
import type { BudgetView as View } from './useBudgetView.ts';

export interface BudgetViewProperties {
  readonly month: Month;
  readonly view: View;
}

interface BudgetViewWithWarnings extends BudgetViewProperties {
  readonly budget: BudgetMonth;
}

export function BudgetView({ month, budget, view }: BudgetViewWithWarnings) {
  const { editing, setEditing, clear, edits, list, isSearching, found, hasGroups, chosen } = view;
  const closeEditor = () => {
    setEditing(null);
  };
  return (
    <>
      <BudgetToolbar month={month} budget={budget} view={view} />
      <Flex gap={16} align="flex-start" wrap={false} className={styles['budgetWithSummary']}>
        <div className={clsx('app-table-wrap app-table-page', toolbar['table'])}>
          <BudgetTable month={month} view={view} />
        </div>
        <CategorySummary budget={budget} categories={chosen} onClear={clear} />
      </Flex>
      {isSearching && found.length === 0 && <NoMatches what="categories" search={view.search} />}
      {!hasGroups && (
        <Muted>
          Start by adding a category group, such as “Bills” or “Everyday spending”. <GuideLink />
        </Muted>
      )}
      <DrawnAfter>
        <EditButtons list={list} onEdit={setEditing} />
      </DrawnAfter>
      {list && <CategoryEditor data={list} edits={edits} editing={editing} onClose={closeEditor} />}
    </>
  );
}
