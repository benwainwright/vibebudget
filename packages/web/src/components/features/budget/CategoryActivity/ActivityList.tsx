import { ActivityHead } from '#src/components/domain/transactions/ActivityHead.tsx';
import type { BudgetCategoryLine, Month } from '@budget/core';
import { Flex } from 'antd';
import { Link } from 'react-router';
import { ActivityTotal } from './ActivityTotal.tsx';
import { ActivityRow } from '#src/components/domain/transactions/ActivityRow.tsx';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { categoryMonthLink } from '#src/lib/search-link.ts';
import { useCategoryActivity } from '#src/queries/use-queries.ts';

interface ActivityListProperties {
  readonly month: Month;
  readonly category: BudgetCategoryLine;
}

export function ActivityList({ month, category }: ActivityListProperties) {
  const activity = useCategoryActivity(month, category.id);
  if (activity.error) {
    return <LoadFailed what="the transactions" />;
  }
  if (!activity.data) {
    return <Loading />;
  }
  if (activity.data.length === 0) {
    return <Muted>No transactions this month.</Muted>;
  }
  return (
    <Flex vertical gap={12}>
      <div className="app-table-wrap">
        <table className="app-table" aria-label={`Activity in ${category.name}`}>
          <ActivityHead />
          <tbody>
            {activity.data.map(({ split, amount, ...item }) => (
              <ActivityRow key={item.id} {...item} isSplit={split}>
                <Amount value={amount} />
              </ActivityRow>
            ))}
          </tbody>
          <ActivityTotal total={category.activity} />
        </table>
      </div>
      <Link to={categoryMonthLink(category.name, month)}>Open in Transactions</Link>
    </Flex>
  );
}
