import type { Month, BudgetCategoryLine } from '@budget/core';
import { useCategoryActivity } from '../../../queries/use-queries.ts';
import { Alert, Spin } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { ActivityTable } from '../../ActivityTable/ActivityTable.tsx';
import { Link } from 'react-router';
import { categoryMonthLink } from '../../../lib/search-link.ts';

interface ActivityListProperties {
  readonly month: Month;
  readonly category: BudgetCategoryLine;
}

export function ActivityList({ month, category }: ActivityListProperties) {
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
