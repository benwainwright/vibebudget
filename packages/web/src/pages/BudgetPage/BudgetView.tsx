import styles from '../../components/CategorySummary/CategorySummary.module.css';
import type { Month } from '@budget/core';
import { Flex } from 'antd';
import { CategoryEditor } from '../../components/CategoryEditor/CategoryEditor.tsx';
import { CategorySummary } from '../../components/CategorySummary/CategorySummary.tsx';
import { Muted } from '../../components/Muted.tsx';
import { BudgetTable } from './BudgetTable/BudgetTable.tsx';
import { CategorySearch } from './CategorySearch.tsx';
import { EditButtons } from './EditButtons.tsx';
import type { BudgetView as View } from './useBudgetView.ts';

export interface BudgetViewProperties {
  readonly month: Month;
  readonly view: View;
}

export function BudgetView({ month, view }: BudgetViewProperties) {
  const { search, setSearch, editing, setEditing, clear, edits, list, isSearching, found, hasGroups, hasVisible, chosen } = view;
  const closeEditor = () => {
    setEditing(null);
  };
  return (
    <>
      {hasVisible && <CategorySearch search={search} setSearch={setSearch} />}
      <Flex gap={16} align="flex-start" wrap={false} className={styles['budgetWithSummary']}>
        <div className="app-table-wrap" style={{ flex: 1, minWidth: 0 }}>
          <BudgetTable month={month} view={view} />
        </div>
        {chosen.length > 0 && <CategorySummary categories={chosen} onClear={clear} />}
      </Flex>
      {isSearching && found.length === 0 && <Muted>No categories match.</Muted>}
      {!hasGroups && <Muted>Start by adding a category group, such as “Bills” or “Everyday spending”.</Muted>}
      <EditButtons list={list} onEdit={setEditing} />
      {list && <CategoryEditor data={list} edits={edits} editing={editing} onClose={closeEditor} />}
    </>
  );
}
