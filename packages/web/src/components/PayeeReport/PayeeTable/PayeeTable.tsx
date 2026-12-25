import { shortMonth } from '../../../lib/format.ts';
import { PayeeLine } from '../PayeeLine/PayeeLine.tsx';
import type { usePayeeReport } from '../usePayeeReport.ts';

type PayeeTableProperties = Readonly<
  Pick<ReturnType<typeof usePayeeReport>, 'shown' | 'what' | 'grouping' | 'months' | 'drawn' | 'transactionsOf'>
>;

export function PayeeTable({ shown, what, grouping, months, drawn, transactionsOf }: PayeeTableProperties) {
  return (
    shown.length > 0 && (
      <div className="app-table-wrap">
        <table className="app-table" style={{ minWidth: 600 }} aria-label={`Spending by ${what} and month`}>
          <thead>
            <tr>
              <th className="sticky-left" style={{ minWidth: 180 }}>
                {grouping === 'tag' ? 'Payee tag' : 'Payee'}
              </th>
              {months.map((month) => (
                <th key={month} className="num">
                  {shortMonth(month)}
                </th>
              ))}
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
      </div>
    )
  );
}
