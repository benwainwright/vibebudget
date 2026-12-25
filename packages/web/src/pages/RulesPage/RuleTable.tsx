import type { Rule } from '@budget/core';
import { Table } from 'antd';
import { SortableList } from '../../components/Sortable/SortableList.tsx';
import { SortableRow } from '../../components/Sortable/SortableRow/SortableRow.tsx';
import { rowTestId } from '../../lib/row-test-id.ts';
import { ruleColumns } from './rule-columns.tsx';
import type { Rules } from './useRulesPage.ts';

interface RuleTableProperties {
  readonly page: Rules;
}

export function RuleTable({ page }: RuleTableProperties) {
  const { rules, isNarrow, reorder } = page;
  const list = rules.data ?? [];
  return (
    <SortableList ids={list.map((rule) => rule.id)} onReorder={reorder.mutate}>
      <Table<Rule>
        components={{ body: { row: SortableRow } }}
        rowKey="id"
        dataSource={list}
        loading={rules.isPending}
        pagination={false}
        showHeader={!isNarrow}
        size={isNarrow ? 'small' : undefined}
        onRow={rowTestId((rule) => `rule-${rule.name}`)}
        locale={{ emptyText: rules.data ? 'No rules yet.' : ' ' }}
        columns={ruleColumns(page)}
      />
    </SortableList>
  );
}
