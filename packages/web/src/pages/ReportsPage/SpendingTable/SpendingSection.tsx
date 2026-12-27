import type { ReportKind } from '@budget/core';
import { TotalCells } from '#src/components/features/reports/ReportTable/TotalCells.tsx';
import { add, type Section } from './arrange.ts';
import type { useSpendingTable } from './useSpendingTable.ts';

interface SpendingSectionProperties extends Pick<
  ReturnType<typeof useSpendingTable>,
  'months' | 'drill'
> {
  readonly kind: ReportKind;
  readonly section: Section;
}

export function SpendingSection({
  kind,
  section,
  months,
  drill,
}: Readonly<SpendingSectionProperties>) {
  const { name, rows } = section;
  const amounts = add(
    rows.map((item) => item.row),
    months.length,
  );
  const isIncome = kind === 'income';
  return (
    <>
      <tr className="app-table-group" data-testid={`${isIncome ? 'income' : 'group'}-${name}`}>
        <th scope="row" className="sticky-left">
          {name}
        </th>
        <TotalCells amounts={amounts} strong drill={drill({ kind, name, items: rows })} />
      </tr>
      {rows.map((item) => (
        <tr
          key={String(item.row.categoryId)}
          data-testid={`${isIncome ? 'income' : 'row'}-${item.name}`}
        >
          <th scope="row" className="sticky-left" style={{ paddingLeft: 24 }}>
            {item.name}
          </th>
          <TotalCells
            amounts={item.row.amounts}
            drill={drill({ kind, name: item.name, items: [item] })}
          />
        </tr>
      ))}
    </>
  );
}
