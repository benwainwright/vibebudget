import type { BudgetCategoryLine, Month } from '@budget/core';
import { computeActivityWithCash } from '#src/budget/activity-with-cash.ts';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { ActivityRow } from '#src/components/domain/transactions/ActivityRow.tsx';
import { ActivityTable } from '#src/components/domain/transactions/ActivityTable.tsx';
import { getCategoryMonthLink } from '#src/lib/search-link.ts';
import { useCategoryActivity } from '#src/queries/use-queries.ts';
import { PaidInCash } from './PaidInCash.tsx';

interface ActivityListProperties {
  readonly month: Month;
  readonly category: BudgetCategoryLine;
  readonly title: string;
}

export function ActivityList({ month, category, title }: ActivityListProperties) {
  const activity = useCategoryActivity(month, category.id);
  if (activity.isLoadingError) {
    return <LoadFailed what="the transactions" />;
  }
  if (!activity.data) {
    return <Loading />;
  }
  if (activity.data.length === 0) {
    return <EmptyPage>No transactions this month.</EmptyPage>;
  }
  return (
    <>
      <ActivityTable label={title} total={computeActivityWithCash(category)} search={getCategoryMonthLink(category.name, month)}>
        {activity.data.map(({ split, amount, ...item }) => (
          <ActivityRow key={item.id} {...item} isSplit={split}>
            <Amount value={amount} />
          </ActivityRow>
        ))}
      </ActivityTable>
      <PaidInCash amount={category.cashActivity ?? 0} />
    </>
  );
}
