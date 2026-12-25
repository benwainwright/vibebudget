import type { BudgetCategoryLine, Minor } from '@budget/core';
import { partlyFundedBy } from '../../budget/shown-groups.ts';
import { Tag } from 'antd';
import { money } from '../../lib/format.ts';

function colourOf(available: Minor, needs: Minor): string {
  if (available < 0) {
    return 'red';
  }
  if (needs > 0) {
    return 'gold';
  }
  return available > 0 ? 'green' : 'default';
}

interface AvailableTagProperties {
  readonly category: BudgetCategoryLine;
  readonly month: string;
}

export function AvailableTag({ category, month }: AvailableTagProperties) {
  const needs = partlyFundedBy(category, month);
  return (
    <Tag
      color={colourOf(category.available, needs)}
      title={needs > 0 ? `Partly funded: needs ${money(needs)} more` : undefined}
      data-testid="available"
      style={{ marginInlineEnd: 0, fontSize: 14, padding: '2px 8px', cursor: 'pointer' }}
    >
      {money(category.available)}
    </Tag>
  );
}
