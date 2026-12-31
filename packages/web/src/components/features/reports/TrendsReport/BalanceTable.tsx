import { MonthHeads } from '#src/components/features/reports/ReportTable/MonthHeads.tsx';
import { ReportScroll } from '#src/components/features/reports/ReportTable/ReportScroll.tsx';
import { BalanceRow } from './BalanceRow.tsx';
import type { useTrendsReport } from './useTrendsReport.ts';

type BalanceTableProperties = Readonly<Pick<ReturnType<typeof useTrendsReport>, 'months' | 'accounts' | 'worth'>>;

export function BalanceTable({ months, accounts, worth }: BalanceTableProperties) {
  return (
    <ReportScroll months={months} label="Balances table">
      <table className="app-table" aria-label="Balances by account and month">
        <thead>
          <tr>
            <th className="sticky-left report-names">Account</th>
            <MonthHeads months={months} />
          </tr>
        </thead>
        <tbody>
          {accounts.map(({ accountId, name, balances }) => (
            <BalanceRow key={accountId} name={name} testId={`balance-${name}`} balances={balances.slice(0, months.length)} />
          ))}
        </tbody>
        <tfoot>
          <BalanceRow name="Net worth" testId="balance-total" balances={worth.map((at) => at.worth)} strong />
        </tfoot>
      </table>
    </ReportScroll>
  );
}
