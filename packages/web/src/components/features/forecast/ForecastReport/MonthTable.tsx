import type { Forecast } from '@budget/core';
import { PageTable } from '#src/components/core/PageTable/PageTable.tsx';
import { MonthRow } from './MonthRow.tsx';

interface MonthTableProperties {
  readonly data: Forecast;
}

export function MonthTable({ data }: MonthTableProperties) {
  return (
    <PageTable label="Forecast table">
      <table className="app-table" style={{ minWidth: 720 }} aria-label="Forecast by month">
        <thead>
          <tr>
            <th className="sticky-left">Month</th>
            <th className="num">Start</th>
            <th className="num">Coming in</th>
            <th className="num">Going out</th>
            <th className="num">Not funded</th>
            <th className="num">End</th>
            <th className="num">Set aside</th>
            <th className="num">Lowest</th>
            <th className="num">Buffer built</th>
          </tr>
        </thead>
        <tbody>
          {data.months.map((month) => (
            <MonthRow key={month.month} month={month} />
          ))}
        </tbody>
      </table>
    </PageTable>
  );
}
