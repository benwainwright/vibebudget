import type { Month } from '@budget/core';
import { shortMonth } from '../../../lib/format.ts';

interface GridHeadProperties {
  readonly months: readonly Month[];
}

export function GridHead({ months }: GridHeadProperties) {
  return (
    <thead>
      <tr>
        <th className="sticky-left">Category</th>
        {months.map((month) => (
          <th key={month} className="num">
            {shortMonth(month)}
          </th>
        ))}
      </tr>
    </thead>
  );
}
