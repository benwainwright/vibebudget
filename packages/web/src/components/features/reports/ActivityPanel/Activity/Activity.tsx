import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { MoreRows } from '#src/components/core/MoreRows/MoreRows.tsx';
import { ActivityTable } from '#src/components/domain/transactions/ActivityTable.tsx';
import type { ActivityOf } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';
import { ActivitySection } from './ActivitySection.tsx';
import { getActivityLink } from './activity-link.ts';
import { sum } from './sum.ts';
import { useActivity } from './useActivity.ts';

interface ActivityProperties {
  readonly of: ActivityOf;
}

export function Activity({ of }: ActivityProperties) {
  const { error, items, sections, shown, drawn, showMore } = useActivity(of);
  if (error) {
    return <LoadFailed what="the transactions" />;
  }
  if (!items) {
    return <Loading />;
  }
  return (
    <ActivityTable
      label={of.title}
      total={sum(items)}
      search={getActivityLink(of)}
      more={<MoreRows more={drawn < items.length} onMore={showMore} />}
    >
      {sections.map((section) => (
        <ActivitySection key={String(section.id)} section={section} categories={of.categories} shown={shown} />
      ))}
    </ActivityTable>
  );
}
