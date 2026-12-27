import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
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
  const isPartly = needs > 0;
  return (
    <Tag
      {...(isPartly && { 'data-tip': `Partly funded: needs ${money(needs)} more` })}
      color={COLOURS[leftTone(category.available, needs)]}
      data-testid="available"
      style={{
        marginInlineEnd: 0,
        fontSize: '0.875rem',
        padding: '2px 8px',
        cursor: 'pointer',
        borderStyle: isPartly ? 'dashed' : 'solid',
      }}
    >
      {money(category.available)}
      {isPartly && <SpokenOnly>, partly funded, needs {money(needs)} more</SpokenOnly>}
    </Tag>
  );
}
