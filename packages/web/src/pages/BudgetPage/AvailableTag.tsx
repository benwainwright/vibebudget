import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import type { BudgetCategoryLine } from '@budget/core';
import { computePartlyFundedBy } from '#src/budget/shown-groups.ts';
import { Tag } from 'antd';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { getLeftTone } from '#src/lib/left-tone.ts';

const COLOURS = { danger: 'red', warning: 'gold', success: 'green', secondary: 'default' } as const;

interface AvailableTagProperties {
  readonly category: BudgetCategoryLine;
  readonly month: string;
}

export function AvailableTag({ category, month }: AvailableTagProperties) {
  const needs = computePartlyFundedBy(category, month);
  const isPartly = needs > 0;
  return (
    <Tag
      {...(isPartly && { 'data-tip': `Partly funded: needs ${formatMoneyAmount(needs)} more` })}
      color={COLOURS[getLeftTone(category.available, needs)]}
      data-testid="available"
      style={{
        marginInlineEnd: 0,
        fontSize: '0.875rem',
        padding: '2px 8px',
        cursor: 'pointer',
        borderStyle: isPartly ? 'dashed' : 'solid',
      }}
    >
      {formatMoneyAmount(category.available)}
      {isPartly && <SpokenOnly>, partly funded, needs {formatMoneyAmount(needs)} more</SpokenOnly>}
    </Tag>
  );
}
