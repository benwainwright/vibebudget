import type { BudgetCategoryLine } from '@budget/core';
import { partlyFundedBy } from '../../../budget/shown-groups.ts';
import { Tag } from 'antd';
import { money } from '../../../lib/format.ts';

export function AvailableTag({ category, month }: { category: BudgetCategoryLine; month: string }) {
  const needs = partlyFundedBy(category, month);
  return (
    <Tag
      color={category.available < 0 ? 'red' : needs > 0 ? 'gold' : category.available > 0 ? 'green' : 'default'}
      title={needs > 0 ? `Partly funded: needs ${money(needs)} more` : undefined}
      data-testid="available"
      style={{ marginInlineEnd: 0, fontSize: 14, padding: '2px 8px', cursor: 'pointer' }}
    >
      {money(category.available)}
    </Tag>
  );
}
