import type { ReportActivity } from '@budget/core';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { ActivityRow } from '#src/components/domain/transactions/ActivityRow.tsx';
import { sum } from './sum.ts';

interface ActivitySectionProperties {
  readonly section: { readonly items: ReportActivity[]; readonly id: string | null; readonly name: string };
  readonly categories: { readonly id: string | null; readonly name: string }[];
  readonly shown: Set<ReportActivity>;
}

export function ActivitySection({ section, categories, shown }: ActivitySectionProperties) {
  return (
    <>
      {categories.length > 1 && (
        <tr className="app-table-group" data-testid={`activity-category-${section.name}`}>
          <th scope="row" colSpan={2}>
            {section.name}
          </th>
          <td className="num">
            <Amount value={sum(section.items)} />
          </td>
        </tr>
      )}
      {section.items
        .filter((item) => shown.has(item))
        .map((item) => (
          <ActivityRow key={item.id} {...item}>
            <Amount value={item.amount} />
          </ActivityRow>
        ))}
    </>
  );
}
