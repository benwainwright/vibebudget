import { PageTable } from '#src/components/core/PageTable/PageTable.tsx';
import { AmountCell } from '#src/components/features/reports/ReportTable/AmountCell/AmountCell.tsx';
import type { RegularCosts } from './regular-costs.ts';
import { RegularRows } from './RegularRows.tsx';

interface RegularTableProperties {
  readonly costs: RegularCosts;
}

export function RegularTable({ costs }: RegularTableProperties) {
  return (
    <PageTable label="Regular payments table">
      <table className="app-table" aria-label="Regular payments by cost">
        <thead>
          <tr>
            <th className="report-names">Payment</th>
            <th className="num">Each time</th>
            <th className="num">A month</th>
            <th className="num">A year</th>
          </tr>
        </thead>
        <RegularRows name="Going out" group={costs.out} />
        <RegularRows name="Coming in" group={costs.in} />
        <tfoot>
          <tr data-testid="regular-left">
            <th scope="row">Left over</th>
            <td />
            <AmountCell amount={costs.left.monthly} strong />
            <AmountCell amount={costs.left.yearly} strong />
          </tr>
        </tfoot>
      </table>
    </PageTable>
  );
}
