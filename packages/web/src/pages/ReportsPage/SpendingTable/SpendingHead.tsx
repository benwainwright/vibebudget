import type { Month } from '@budget/core';
import { MonthHeads } from '#src/components/features/reports/ReportTable/MonthHeads.tsx';

interface SpendingHeadProperties {
  readonly months: readonly Month[];
}

export function SpendingHead({ months }: SpendingHeadProperties) {
  return (
    <thead>
      <tr>
        <th className="sticky-left report-names">Category</th>
        <MonthHeads months={months} />
        <th className="num">Total</th>
        <th className="num">Average</th>
      </tr>
    </thead>
  );
}
