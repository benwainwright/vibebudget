import { ActivityHead } from '#src/components/domain/transactions/ActivityHead.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { ActivitySection } from './ActivitySection.tsx';

import { sum } from './sum.ts';
import type { ActivityOf } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';
import { useActivity } from './useActivity.ts';
import { Flex } from 'antd';

import { money } from '#src/lib/format.ts';

import { MoreRows } from '#src/components/core/MoreRows/MoreRows.tsx';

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
    <Flex vertical gap={12}>
      <div className="app-table-wrap">
        <table className="app-table" aria-label={of.title}>
          <ActivityHead />
          <tbody>
            {sections.map((section) => (
              <ActivitySection
                key={String(section.id)}
                section={section}
                categories={of.categories}
                shown={shown}
              />
            ))}
          </tbody>
          <tfoot>
            <tr data-testid="activity-total">
              <th colSpan={2}>Total</th>
              <th className="num">{money(sum(items))}</th>
            </tr>
          </tfoot>
        </table>
        <MoreRows more={drawn < items.length} onMore={showMore} />
      </div>
    </Flex>
  );
}
