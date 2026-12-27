import type { BudgetCategoryLine } from '@budget/core';
import { partlyFundedBy } from '#src/budget/shown-groups.ts';
import { Tag } from 'antd';
import { money } from '#src/lib/format.ts';
import { leftTone } from '#src/lib/left-tone.ts';

const COLOURS = { danger: 'red', warning: 'gold', success: 'green', secondary: 'default' } as const;

interface AvailableTagProperties {
  readonly category: BudgetCategoryLine;
  readonly month: string;
}

export function AvailableTag({ category, month }: AvailableTagProperties) {
  const needs = partlyFundedBy(category, month);
  return (
    <Tag
      color={COLOURS[leftTone(category.available, needs)]}
      title={needs > 0 ? `Partly funded: needs ${money(needs)} more` : undefined}
      data-testid="available"
      style={{ marginInlineEnd: 0, fontSize: 14, padding: '2px 8px', cursor: 'pointer' }}
    >
      {money(category.available)}
    </Tag>
  );
}
