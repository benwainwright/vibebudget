import { useReportRange } from '../../../components/ReportRangePicker/useReportRange.ts';
import { useSpending, useCategories } from '../../../queries/use-queries.ts';
import { useState, Fragment } from 'react';
import { type ActivityOf, ActivityPanel } from '../../../components/ActivityPanel/ActivityPanel.tsx';
import { incomeRows, arrange, add, type Section } from './arrange.ts';
import { type ReportKind, formatMonth, lastDayOf } from '@budget/core';
import { formatDate, shortMonth } from '../../../lib/format.ts';
import { totals } from '../../../components/ReportTable/totals.tsx';
import { Flex, Alert, Spin } from 'antd';
import { ReportHeading } from '../../../components/ReportTable/ReportHeading/ReportHeading.tsx';
import { Muted } from '../../../components/Muted/Muted.tsx';

export function SpendingTable() {
  const { range } = useReportRange();
  const report = useSpending(range.from, range.to);
  const categories = useCategories();

  const [opened, setOpened] = useState<ActivityOf | null>(null);

  const data = report.data ?? { months: [], rows: [], income: [] };
  const months = data.months;
  const income = incomeRows(data.income);
  const sections = arrange({ rows: data.rows, groups: categories.data?.groups ?? [], categories: categories.data?.categories ?? [] });
  const isAny = income.length + sections.length > 0;
  const cameIn = add(data.income, months.length);
  const spent = add(data.rows, months.length);

  const drill = ({ kind, name, items }: { kind: ReportKind; name: string; items: Section['rows'] }) => ({
    name,
    months,
    open: (month: string | null) => {
      setOpened({
        kind,
        title: `${name}, ${month === null ? `${formatDate(range.from)} to ${formatDate(range.to)}` : formatMonth(month)}`,
        from: month !== null && `${month}-01` > range.from ? `${month}-01` : range.from,
        to: month !== null && lastDayOf(month) < range.to ? lastDayOf(month) : range.to,
        categories: items.map((item) => ({ id: item.row.categoryId, name: item.name })),
      });
    },
  });
  const sectionRows = (kind: ReportKind, section: Section) => (
    <Fragment key={`${kind}-${section.name}`}>
      <tr className="app-table-group" data-testid={`${kind === 'income' ? 'income' : 'group'}-${section.name}`}>
        <td className="sticky-left">{section.name}</td>
        {totals({
          amounts: add(
            section.rows.map((item) => item.row),
            months.length,
          ),
          strong: true,
          drill: drill({ kind, name: section.name, items: section.rows }),
        })}
      </tr>
      {section.rows.map((item) => (
        <tr key={String(item.row.categoryId)} data-testid={`${kind === 'income' ? 'income' : 'row'}-${item.name}`}>
          <td className="sticky-left" style={{ paddingLeft: 24 }}>
            {item.name}
          </td>
          {totals({ amounts: item.row.amounts, strong: false, drill: drill({ kind, name: item.name, items: [item] }) })}
        </tr>
      ))}
    </Fragment>
  );

  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What came in, and what went out of each category after refunds. Transfers between accounts and accounts’ starting balances aren’t
        counted. Press an amount to see what it’s made of.
      </ReportHeading>
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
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
              {income.length > 0 && sectionRows('income', { name: 'Income', rows: income })}
              {sections.map((section) => sectionRows('spending', section))}
            </tbody>
            <tfoot>
              <tr data-testid="row-total">
                <th className="sticky-left">Total spent</th>
                {totals({ amounts: spent, strong: true })}
              </tr>
              <tr data-testid="row-left">
                <th className="sticky-left">Income less spending</th>
                {totals({ amounts: cameIn.map((amount, index) => amount - (spent.at(index) as number)), strong: true })}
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
