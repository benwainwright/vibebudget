import { Loading } from '../../Loading/Loading.tsx';
import { ActivitySection } from './ActivitySection/ActivitySection.tsx';

import { sum } from './sum.ts';
import type { ActivityOf } from '../ActivityPanel.tsx';
import { useReportActivity } from '../../../queries/use-queries.ts';
import { useDrawnRows } from '../../MoreRows/useDrawnRows.ts';
import { Alert, Flex } from 'antd';

import { money } from '../../../lib/format.ts';

import { MoreRows } from '../../MoreRows/MoreRows.tsx';

interface ActivityProperties {
  readonly of: ActivityOf;
}

export function Activity({ of }: ActivityProperties) {
  const { kind, from, to, categories } = of;
  const activity = useReportActivity({ kind, from, to, categoryIds: categories.map((category) => category.id) });
  const { drawn, showMore } = useDrawnRows(`${kind} ${of.title}`);

  if (activity.error) return <Alert type="error" title={activity.error.message} />;
  if (!activity.data) {
    return <Loading />;
  }
  const items = activity.data;
  const sections = categories
    .map((category) => ({ ...category, items: items.filter((item) => item.categoryId === category.id) }))
    .filter((section) => section.items.length > 0);
  const shown = new Set(sections.flatMap((section) => section.items).slice(0, drawn));
  return (
    <Flex vertical gap={12}>
      <div className="app-table-wrap">
        <table className="app-table" aria-label={of.title}>
          <tbody>
            {sections.map((section) => (
              <ActivitySection key={String(section.id)} section={section} categories={categories} shown={shown} />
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
