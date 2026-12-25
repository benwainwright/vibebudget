import { Loading } from '#src/components/Loading.tsx';
import { ActivitySection } from './ActivitySection.tsx';

import { sum } from './sum.ts';
import type { ActivityOf } from '#src/components/ActivityPanel/ActivityPanel.tsx';
import { useActivity } from './useActivity.ts';
import { Alert, Flex } from 'antd';

import { money } from '#src/lib/format.ts';

import { MoreRows } from '#src/components/MoreRows/MoreRows.tsx';

interface ActivityProperties {
  readonly of: ActivityOf;
}

export function Activity({ of }: ActivityProperties) {
  const { error, items, sections, shown, drawn, showMore } = useActivity(of);
  if (error) {
    return <Alert type="error" title={error.message} />;
  }
  if (!items) {
    return <Loading />;
  }
  return (
    <Flex vertical gap={12}>
      <div className="app-table-wrap">
        <table className="app-table" aria-label={of.title}>
          <tbody>
            {sections.map((section) => (
              <ActivitySection key={String(section.id)} section={section} categories={of.categories} shown={shown} />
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
