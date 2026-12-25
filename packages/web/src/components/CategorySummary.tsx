import type { BudgetCategoryLine, Minor } from '@budget/core';
import { Button, Flex, Grid, Typography } from 'antd';
import { targetToGo } from '../budgetGroups.ts';
import { money } from '../format.ts';

/** The totals of the categories ticked on the budget. What was left over, assigned and spent add up to what's available. */
export function summarise(categories: readonly BudgetCategoryLine[]) {
  const total = (of: (category: BudgetCategoryLine) => Minor) => categories.reduce((sum, category) => sum + of(category), 0);
  return {
    leftover: total((category) => category.available - category.assigned - category.activity),
    assigned: total((category) => category.assigned),
    activity: total((category) => category.activity),
    available: total((category) => category.available),
    toAdd: total(targetToGo),
  };
}

/**
 * Totals for the categories ticked on the budget: beside the table on a wide
 * screen, and kept in reach along the bottom on a narrower one.
 */
export function CategorySummary({ categories, onClear }: { categories: readonly BudgetCategoryLine[]; onClear: () => void }) {
  const beside = Grid.useBreakpoint().xl === true;
  const { leftover, assigned, activity, available, toAdd } = summarise(categories);
  const row = (label: string, amount: Minor, strong = false) => (
    <Flex justify="space-between" gap={12}>
      <dt>{label}</dt>
      <dd>
        <Typography.Text strong={strong} type={amount < 0 && strong ? 'danger' : undefined}>
          {money(amount)}
        </Typography.Text>
      </dd>
    </Flex>
  );
  return (
    <section aria-label="Summary" className={`category-summary ${beside ? 'beside' : 'below'}`}>
      <Flex justify="space-between" align="center" gap={8}>
        <Typography.Text strong>
          {categories.length === 1 ? categories[0]?.name : `${String(categories.length)} categories`}
        </Typography.Text>
        <Button type="link" size="small" aria-label="Clear selection" onClick={onClear} style={{ paddingInline: 0 }}>
          Clear
        </Button>
      </Flex>
      <dl>
        {row('Left over from last month', leftover)}
        {row('Assigned', assigned)}
        {row('Activity', activity)}
        {row('Available', available, true)}
        {row('To add', toAdd)}
      </dl>
    </section>
  );
}
