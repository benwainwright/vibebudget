import type { Category, CategoryGroup, SpendingRow } from '@budget/core';
import { LineChartOutlined, ShopOutlined, TableOutlined } from '@ant-design/icons';
import { ForecastReport } from '../components/ForecastReport.tsx';
import { Alert, Flex, Spin, Tabs } from 'antd';
import { Fragment } from 'react';
import { useSearchParams } from 'react-router';
import { useReportRange } from '../components/ReportRangePicker.tsx';
import { ReportHeading, totals } from '../components/ReportTable.tsx';
import { shortMonth } from '../format.ts';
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

/** Money spent in each category, a column for each month. */
function SpendingTable() {
  const { range } = useReportRange();
  const report = useSpending(range.from, range.to);
  const categories = useCategories();

  const data = report.data ?? { months: [], rows: [] };
  const months = data.months;
  const sections = arrange(data.rows, categories.data?.groups ?? [], categories.data?.categories ?? []);

  return (
    <Flex vertical gap={16}>
      <ReportHeading>What went out of each category, after refunds. Income and transfers between accounts aren’t spending.</ReportHeading>
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      {report.data && sections.length === 0 && <Muted>No spending between these dates.</Muted>}
      {sections.length > 0 && (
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
              {sections.map((section) => (
                <Fragment key={section.name}>
                  <tr className="app-table-group" data-testid={`group-${section.name}`}>
                    <td className="sticky-left">{section.name}</td>
                    {totals(
                      add(
                        section.rows.map((item) => item.row),
                        months.length,
                      ),
                      true,
                    )}
                  </tr>
                  {section.rows.map((item) => (
                    <tr key={String(item.row.categoryId)} data-testid={`row-${item.name}`}>
                      <td className="sticky-left" style={{ paddingLeft: 24 }}>
                        {item.name}
                      </td>
                      {totals(item.row.amounts)}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr data-testid="row-total">
                <th className="sticky-left">Total spent</th>
                {totals(add(data.rows, months.length), true)}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Flex>
  );
}

const TABS = ['spending', 'payees', 'forecast'] as const;

/** Reports, a tab each. */
export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((value) => value === params.get('tab')) ?? 'spending';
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
          {
            key: 'forecast',
            label: 'Forecast',
            icon: <LineChartOutlined aria-hidden />,
            children: <ForecastReport />,
          },
        ]}
      />
    </Flex>
  );
}
