import type { Month } from '@budget/core';
import { shortMonth } from '../../../lib/format.ts';

interface SpendingHeadProperties {
  readonly months: readonly Month[];
}

export function SpendingHead({ months }: SpendingHeadProperties) {
  return (
    <thead>
      <tr>
        <th className="sticky-left" style={{ minWidth: 180 }}>
          Category
        </th>
        {months.map((month) => (
          <th key={month} className="num">
            {shortMonth(month)}
          </th>
        ))}
        <th className="num">Total</th>
        <th className="num">Average</th>
      </tr>
    </thead>
  );
}
