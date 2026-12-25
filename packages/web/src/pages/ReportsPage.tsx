import {
  type Category,
  type CategoryGroup,
  formatMonth,
  INCOME_CATEGORY_ID,
  lastDayOf,
  type ReportKind,
  type SpendingRow,
} from '@budget/core';
import { ShopOutlined, TableOutlined } from '@ant-design/icons';
import { Alert, Flex, Spin, Tabs } from 'antd';
import { Fragment, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { ActivityPanel, type ActivityOf } from '../components/ActivityPanel.tsx';
import { useReportRange } from '../components/ReportRangePicker.tsx';
import { ReportHeading, totals } from '../components/ReportTable.tsx';
import { formatDate, shortMonth } from '../format.ts';
import { useCategories, useSpending } from '../queries.ts';
import { PayeeReport } from './PayeeReport.tsx';
import { Muted, PageHeader } from '../ui.tsx';

export { shortMonth };

interface Section {
  name: string;
  rows: { name: string; row: SpendingRow }[];
}

/**
 * Puts the report's rows under their category groups, in the order the budget
 * shows them. Spending without a category, or in a category since deleted,
 * goes last.
 */
export function arrange(rows: SpendingRow[], groups: CategoryGroup[], categories: Category[]): Section[] {
  const byCategory = new Map(rows.map((row) => [row.categoryId, row]));
  const sections: Section[] = [...groups]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((group) => ({
      name: group.name,
      rows: categories
        .filter((category) => category.groupId === group.id && byCategory.has(category.id))
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((category) => ({ name: category.name, row: byCategory.get(category.id) as SpendingRow })),
    }));
  const known = new Set(
    categories.filter((category) => groups.some((group) => group.id === category.groupId)).map((category) => category.id),
  );
  const other = rows
    .filter((row) => row.categoryId === null || !known.has(row.categoryId))
    .map((row) => ({ name: row.categoryId === null ? 'Uncategorised' : 'A deleted category', row }));
  return [...sections, { name: 'Other', rows: other }].filter((section) => section.rows.length > 0);
}

const add = (rows: SpendingRow[], count: number) =>
  Array.from({ length: count }, (_, index) => rows.reduce((total, row) => total + (row.amounts[index] as number), 0));

/** The report's income: what went to Ready to Assign, then money in without a category yet. */
const incomeRows = (rows: SpendingRow[]) =>
  [
    { name: 'Ready to Assign', row: rows.find((row) => row.categoryId === INCOME_CATEGORY_ID) },
    { name: 'Uncategorised', row: rows.find((row) => row.categoryId === null) },
  ].filter((item): item is Section['rows'][number] => item.row !== undefined);

/** Money in, and money spent in each category, a column for each month. Pressing an amount lists what it's made of. */
function SpendingTable() {
  const { range } = useReportRange();
  const report = useSpending(range.from, range.to);
  const categories = useCategories();

  const [opened, setOpened] = useState<ActivityOf | null>(null);

  const data = report.data ?? { months: [], rows: [], income: [] };
  const months = data.months;
  const income = incomeRows(data.income);
  const sections = arrange(data.rows, categories.data?.groups ?? [], categories.data?.categories ?? []);
  const any = income.length + sections.length > 0;
  const cameIn = add(data.income, months.length);
  const spent = add(data.rows, months.length);

  /** Lists what a row's amounts are made of, only on the report's days in the month pressed. */
  const drill = (kind: ReportKind, name: string, items: Section['rows']) => ({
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
        {totals(
          add(
            section.rows.map((item) => item.row),
            months.length,
          ),
          true,
          drill(kind, section.name, section.rows),
        )}
      </tr>
      {section.rows.map((item) => (
        <tr key={String(item.row.categoryId)} data-testid={`${kind === 'income' ? 'income' : 'row'}-${item.name}`}>
          <td className="sticky-left" style={{ paddingLeft: 24 }}>
            {item.name}
          </td>
          {totals(item.row.amounts, false, drill(kind, item.name, [item]))}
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
      {report.data && !any && <Muted>No spending or income between these dates.</Muted>}
      {any && (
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
                {totals(spent, true)}
              </tr>
              <tr data-testid="row-left">
                <th className="sticky-left">Income less spending</th>
                {totals(
                  cameIn.map((amount, index) => amount - (spent[index] as number)),
                  true,
                )}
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

const TABS = ['spending', 'payees'] as const;

/** Reports, a tab each. */
export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((value) => value === params.get('tab')) ?? 'spending';
  // The forecast was a tab here before it had a page of its own.
  if (params.get('tab') === 'forecast') {
    const rest = new URLSearchParams(params);
    rest.delete('tab');
    return <Navigate to={`/forecast?${rest}`} replace />;
  }
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Reports" />
      <Tabs
        activeKey={tab}
        onTabClick={(value) => {
          // The dates stay as they are, for the other report.
          const next = new URLSearchParams(params);
          next.set('tab', value);
          setParams(next);
        }}
        destroyOnHidden
        items={[
          {
            key: 'spending',
            label: 'Spending by category',
            icon: <TableOutlined aria-hidden />,
            children: <SpendingTable />,
          },
          {
            key: 'payees',
            label: 'Spending by payee',
            icon: <ShopOutlined aria-hidden />,
            children: <PayeeReport />,
          },
        ]}
      />
    </Flex>
  );
}
