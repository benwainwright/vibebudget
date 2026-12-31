import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';
import type { Rule } from '@budget/core';
import { SortableList } from '#src/components/core/Sortable/SortableList.tsx';
import { SortableRow } from '#src/components/core/Sortable/SortableRow/SortableRow.tsx';
import { createRowTestId } from '#src/lib/row-test-id.ts';
import { NoRules } from './NoRules.tsx';
import { listRuleColumns } from './rule-columns.tsx';
import type { Rules } from './useRulesPage.ts';

interface RuleTableProperties {
  readonly page: Rules;
}

export function RuleTable({ page }: RuleTableProperties) {
  const { rules, isLoading, shown, isNarrow, reorder } = page;
  const list = rules.data ?? [];
  return (
    <SortableList ids={list.map((rule) => rule.id)} onReorder={reorder.mutate}>
      <DataTable<Rule>
        label="Rules"
        isHeadSpoken={isNarrow}
        components={{ body: { row: SortableRow } }}
        className="page-table"
        rowKey="id"
        dataSource={shown}
        tableLayout="fixed"
        isLoading={isLoading}
        size={isNarrow ? 'small' : undefined}
        onRow={createRowTestId((rule) => `rule-${rule.name}`)}
        empty={<NoRules setEditing={page.setEditing} />}
        columns={listRuleColumns(page)}
      />
    </SortableList>
  );
}
