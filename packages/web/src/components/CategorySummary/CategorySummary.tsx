import { type BudgetCategoryLine, type Minor, definedOnly } from '@budget/core';
import { Grid, Flex, Typography, Button } from 'antd';
import { summarise } from './summarise.ts';
import { money } from '../../lib/format.ts';

export function CategorySummary({ categories, onClear }: { categories: readonly BudgetCategoryLine[]; onClear: () => void }) {
  const isBeside = Grid.useBreakpoint().xl === true;
  const { leftover, assigned, activity, available, toAdd } = summarise(categories);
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
      <Flex justify="space-between" align="center" gap={8}>
        <Typography.Text strong>
          {categories.length === 1 ? categories[0]?.name : `${String(categories.length)} categories`}
        </Typography.Text>
        <Button type="link" size="small" aria-label="Clear selection" onClick={onClear} style={{ paddingInline: 0 }}>
          Clear
        </Button>
      </Flex>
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
