import { TotalCells } from '#src/components/features/reports/ReportTable/TotalCells.tsx';
import type { useSpendingTable } from './useSpendingTable.ts';

type SpendingFootProperties = Readonly<Pick<ReturnType<typeof useSpendingTable>, 'spent' | 'left'>>;

export function SpendingFoot({ spent, left }: SpendingFootProperties) {
  return (
    <tfoot>
      <tr data-testid="row-total">
        <th className="sticky-left">Total spent</th>
        <TotalCells amounts={spent} strong />
      </tr>
      <tr data-testid="row-left">
        <th className="sticky-left">Income less spending</th>
        <TotalCells amounts={left} strong />
      </tr>
    </tfoot>
  );
}
