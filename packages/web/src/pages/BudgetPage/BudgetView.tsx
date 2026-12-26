import styles from '#src/components/CategorySummary/CategorySummary.module.css';
import toolbar from './BudgetView.module.css';
import type { BudgetMonth, Month } from '@budget/core';
import { Flex } from 'antd';
import { CategoryEditor } from '#src/components/CategoryEditor/CategoryEditor.tsx';
import { CategorySummary } from '#src/components/CategorySummary/CategorySummary.tsx';
import { DrawnAfter } from '#src/components/FirstRows/DrawnAfter.tsx';
import { GuideLink } from '#src/components/GuideLink.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { BudgetTable } from './BudgetTable/BudgetTable.tsx';
import { BudgetWarnings } from './BudgetWarnings/BudgetWarnings.tsx';
import { CategorySearch } from './CategorySearch.tsx';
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
  const { search, setSearch, editing, setEditing, clear, edits, list, isSearching, found, hasGroups, hasVisible, chosen } = view;
  const closeEditor = () => {
    setEditing(null);
  };
  return (
    <>
      <div className={toolbar['toolbar']}>
        {hasVisible && <CategorySearch search={search} setSearch={setSearch} />}
        <BudgetWarnings month={month} budget={budget} />
      </div>
      <Flex gap={16} align="flex-start" wrap={false} className={styles['budgetWithSummary']}>
        <div className="app-table-wrap" style={{ flex: 1, minWidth: 0 }}>
          <BudgetTable month={month} view={view} />
        </div>
        <CategorySummary budget={budget} categories={chosen} onClear={clear} />
      </Flex>
      {isSearching && found.length === 0 && <Muted>No categories match.</Muted>}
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
