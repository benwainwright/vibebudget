import { Loading } from '../../../components/Loading/Loading.tsx';
import { ActivityPanel } from '../../../components/ActivityPanel/ActivityPanel.tsx';
import { shortMonth } from '../../../lib/format.ts';
import { TotalCells } from '../../../components/ReportTable/TotalCells/TotalCells.tsx';
import { SpendingSection } from './SpendingSection/SpendingSection.tsx';
import { Flex, Alert } from 'antd';
import { ReportHeading } from '../../../components/ReportTable/ReportHeading/ReportHeading.tsx';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { useSpendingTable } from './useSpendingTable.ts';

export function SpendingTable() {
  const { report, opened, setOpened, months, income, sections, isAny, spent, left, drill } = useSpendingTable();
  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What came in, and what went out of each category after refunds. Transfers between accounts and accounts’ starting balances aren’t
        counted. Press an amount to see what it’s made of.
      </ReportHeading>
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && <Loading />}
      {report.data && !isAny && <Muted>No spending or income between these dates.</Muted>}
      {isAny && (
        <div className="app-table-wrap">
          <table className="app-table" style={{ minWidth: 600 }} aria-label="Spending by category and month">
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
            <tbody>
              {income.length > 0 && (
                <SpendingSection kind="income" section={{ name: 'Income', rows: income }} months={months} drill={drill} />
              )}
              {sections.map((section) => (
                <SpendingSection key={section.name} kind="spending" section={section} months={months} drill={drill} />
              ))}
            </tbody>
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
          </table>
        </div>
      )}
      <ActivityPanel
        of={opened}
        onClose={() => {
          setOpened(null);
        }}
      />
    </Flex>
  );
}
