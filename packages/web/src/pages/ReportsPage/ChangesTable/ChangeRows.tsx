import { PageTable } from '#src/components/core/PageTable/PageTable.tsx';
import { ChangeCells } from './ChangeCells.tsx';
import { ChangeSection } from './ChangeSection.tsx';
import type { useChangesTable } from './useChangesTable.ts';

type ChangeRowsProperties = Readonly<Pick<ReturnType<typeof useChangesTable>, 'comparison' | 'open'>>;

export function ChangeRows({ comparison, open }: ChangeRowsProperties) {
  return (
    <PageTable label="Changes table">
      <table className="app-table" aria-label="Changes in spending by category">
        <thead>
          <tr>
            <th className="report-names">Category</th>
            <th className="num">Before</th>
            <th className="num">These dates</th>
            <th className="num">Change</th>
          </tr>
        </thead>
        {comparison.groups.map((group) => (
          <ChangeSection key={group.name} group={group} open={open} />
        ))}
        <tfoot>
          <tr data-testid="change-spent">
            <th scope="row">Total spent</th>
            <ChangeCells of={comparison.spent} strong />
          </tr>
          <tr data-testid="change-income">
            <th scope="row">Income</th>
            <ChangeCells of={comparison.income} strong />
          </tr>
        </tfoot>
      </table>
    </PageTable>
  );
}
