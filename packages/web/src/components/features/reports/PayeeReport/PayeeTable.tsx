import { MonthHeads } from '#src/components/features/reports/ReportTable/MonthHeads.tsx';
import { ReportScroll } from '#src/components/features/reports/ReportTable/ReportScroll.tsx';
import { PayeeLine } from './PayeeLine.tsx';
import type { usePayeeReport } from './usePayeeReport.ts';

type PayeeTableProperties = Readonly<
  Pick<
    ReturnType<typeof usePayeeReport>,
    'shown' | 'what' | 'grouping' | 'months' | 'drawn' | 'transactionsOf'
  >
>;

export function PayeeTable({
  shown,
  what,
  grouping,
  months,
  drawn,
  transactionsOf,
}: PayeeTableProperties) {
  return (
    shown.length > 0 && (
      <ReportScroll months={months}>
        <table
          className="app-table"
          style={{ minWidth: 600 }}
          aria-label={`Spending by ${what} and month`}
        >
          <thead>
            <tr>
              <th className="sticky-left report-names">
                {grouping === 'tag' ? 'Payee tag' : 'Payee'}
              </th>
              <MonthHeads months={months} />
              <th className="num">Total</th>
              <th className="num">Average</th>
              <th className="num">Payments</th>
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, drawn).map((line) => (
              <PayeeLine key={line.name} what={what} transactionsOf={transactionsOf} line={line} />
            ))}
          </tbody>
        </table>
      </ReportScroll>
    )
  );
}
