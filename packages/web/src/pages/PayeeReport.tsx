import { SearchOutlined } from '@ant-design/icons';
import { Alert, Flex, Input, Spin } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { useReportRange } from '../components/ReportRangePicker.tsx';
import { MoreRows, useDrawnRows } from '../components/MoreRows.tsx';
import { shortMonth } from '../format.ts';
import { usePayeeSpending } from '../queries.ts';
import { clause, searchLink } from '../searchLink.ts';
import { Muted } from '../ui.tsx';
import { ReportHeading, totals } from '../components/ReportTable.tsx';

/** Money spent with each payee, the most first, a column for each month. */
export function PayeeReport() {
  const { range } = useReportRange();
  const report = usePayeeSpending(range.from, range.to);
  const [search, setSearch] = useState('');
  const typed = search.trim().toLowerCase();
  const data = report.data ?? { months: [], rows: [] };
  const shown = data.rows.filter((row) => row.payee.toLowerCase().includes(typed));
  const { drawn, showMore } = useDrawnRows(`${search} ${range.from} ${range.to}`);
  const { months } = data;
  // Each payee's transactions over the same days.
  const transactionsOf = (payee: string) => searchLink(`${clause('payee', payee)} and date >= ${range.from} and date <= ${range.to}`);

  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What went to each payee, after refunds, the most first. Income and transfers between accounts aren’t spending; a split’s parts count
        for their own payees.
      </ReportHeading>
      <Input
        placeholder="Find a payee"
        aria-label="Find a payee"
        prefix={<SearchOutlined aria-hidden />}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        allowClear
        style={{ maxWidth: 320 }}
      />
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      {report.data && shown.length === 0 && (
        <Muted>{data.rows.length === 0 ? 'No spending between these dates.' : 'No payees match.'}</Muted>
      )}
      {shown.length > 0 && (
        <div className="app-table-wrap">
          <table className="app-table" style={{ minWidth: 600 }} aria-label="Spending by payee and month">
            <thead>
              <tr>
                <th className="sticky-left" style={{ minWidth: 180 }}>
                  Payee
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
              {shown.slice(0, drawn).map((row) => (
                <tr key={row.payee} data-testid={`payee-${row.payee}`}>
                  <td className="sticky-left">
                    <Link to={transactionsOf(row.payee)} className="category-link">
                      {row.payee}
                    </Link>
                  </td>
                  {totals(row.amounts)}
                  <td className="num">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <MoreRows more={drawn < shown.length} onMore={showMore} />
    </Flex>
  );
}
