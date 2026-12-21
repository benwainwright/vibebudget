import { formatMonth, type BudgetCategoryLine, type Month } from '@budget/core';
import { Alert, Flex, Popover, Spin, Typography } from 'antd';
import { Link } from 'react-router';
import { money } from '../format.ts';
import { useCategoryActivity } from '../queries.ts';
import { categoryMonthLink } from '../searchLink.ts';
import { Muted, PlainButton } from '../ui.tsx';
import { ActivityTable } from './ActivityTable.tsx';

/** The transactions themselves. Only drawn while open, so they're only fetched then. */
function ActivityList({ month, category }: { month: Month; category: BudgetCategoryLine }) {
  const activity = useCategoryActivity(month, category.id);
  if (activity.error) return <Alert type="error" title={activity.error.message} />;
  if (!activity.data) return <Spin aria-label="Loading activity" />;
  if (activity.data.length === 0) return <Muted>No transactions this month.</Muted>;
  return (
    <>
      <ActivityTable items={activity.data} />
      <Link to={categoryMonthLink(category.name, month)}>Open in Transactions</Link>
    </>
  );
}

/** A category's activity on the budget, opening to list the transactions it's made of. */
export function CategoryActivity({ month, category, disabled }: { month: Month; category: BudgetCategoryLine; disabled: boolean }) {
  const amount = money(category.activity);
  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      destroyOnHidden
      content={
        <Flex vertical gap={8} style={{ maxWidth: 520 }}>
          <Typography.Text strong>
            Activity in {category.name}, {formatMonth(month)}
          </Typography.Text>
          <ActivityList month={month} category={category} />
        </Flex>
      }
    >
      <PlainButton
        disabled={disabled}
        aria-label={`What makes up activity in ${category.name}: ${amount}`}
        style={{ textDecoration: 'underline dotted' }}
      >
        {amount}
      </PlainButton>
    </Popover>
  );
}
