import { SummaryHeading } from './SummaryHeading/SummaryHeading.tsx';
import { type BudgetCategoryLine, type Minor, definedOnly } from '@budget/core';
import { Flex, Typography } from 'antd';

import { money } from '../../lib/format.ts';
import { useCategorySummary } from './useCategorySummary.ts';

export interface CategorySummaryProperties {
  readonly categories: readonly BudgetCategoryLine[];
  readonly onClear: () => void;
}

export function CategorySummary({ categories, onClear }: CategorySummaryProperties) {
  const { isBeside, leftover, assigned, activity, available, toAdd } = useCategorySummary({ categories });
  const row = ({ label, amount, strong = false }: { label: string; amount: Minor; strong?: boolean }) => (
    <Flex justify="space-between" gap={12}>
      <dt>{label}</dt>
      <dd>
        <Typography.Text strong={strong} {...definedOnly({ type: amount < 0 && strong ? 'danger' : undefined })}>
          {money(amount)}
        </Typography.Text>
      </dd>
    </Flex>
  );
  return (
    <section aria-label="Summary" className={`category-summary ${isBeside ? 'beside' : 'below'}`}>
      <SummaryHeading categories={categories} onClear={onClear} />
      <dl>
        {row({ label: 'Left over from last month', amount: leftover })}
        {row({ label: 'Assigned', amount: assigned })}
        {row({ label: 'Activity', amount: activity })}
        {row({ label: 'Available', amount: available, strong: true })}
        {row({ label: 'To add', amount: toAdd })}
      </dl>
    </section>
  );
}
