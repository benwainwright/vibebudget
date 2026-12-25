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
export { shortMonth } from '../format.ts';
import { useCategories, useSpending } from '../queries.ts';
import { PayeeReport } from './PayeeReport.tsx';
import { Muted, PageHeader } from '../ui.tsx';

interface Section {
  name: string;
  rows: { name: string; row: SpendingRow }[];
}

interface ArrangeInput {
  rows: SpendingRow[];
  groups: CategoryGroup[];
  categories: Category[];
}

export function arrange({ rows, groups, categories }: ArrangeInput): Section[] {
  const byCategory = new Map(rows.map((row) => [row.categoryId, row]));
  const sections: Section[] = groups
    .toSorted((first, second) => first.sortOrder - second.sortOrder)
    .map((group) => ({
      name: group.name,
      rows: categories
        .filter((category) => category.groupId === group.id && byCategory.has(category.id))
        .toSorted((first, second) => first.sortOrder - second.sortOrder)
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
  Array.from({ length: count }, (_item, index) => rows.reduce((total, row) => total + (row.amounts.at(index) as number), 0));

const incomeRows = (rows: SpendingRow[]) =>
  [
    { name: 'Ready to Assign', row: rows.find((row) => row.categoryId === INCOME_CATEGORY_ID) },
    { name: 'Uncategorised', row: rows.find((row) => row.categoryId === null) },
  ].filter((item): item is Section['rows'][number] => item.row !== undefined);

function SpendingTable() {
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

const TABS = ['spending', 'payees'] as const;

export function ReportsPage() {
  const [parameters, setParameters] = useSearchParams();
  const tab = TABS.find((value) => value === parameters.get('tab')) ?? 'spending';
  if (parameters.get('tab') === 'forecast') {
    const rest = new URLSearchParams(parameters);
    rest.delete('tab');
    return <Navigate to={`/forecast?${rest}`} replace />;
  }
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Reports" />
      <Tabs
        activeKey={tab}
        onTabClick={(value) => {
          const next = new URLSearchParams(parameters);
          next.set('tab', value);
          setParameters(next);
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
