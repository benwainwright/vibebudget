import type { PayeeSpendingRow } from '@budget/core';
import { SearchOutlined } from '@ant-design/icons';
import { Alert, Flex, Input, Segmented, Spin } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { useReportRange } from '../components/ReportRangePicker.tsx';
import { MoreRows, useDrawnRows } from '../components/MoreRows.tsx';
import { ReportHeading, totals } from '../components/ReportTable.tsx';
import { shortMonth } from '../format.ts';
import { usePayees, usePayeeSpending } from '../queries.ts';
import { clause, searchLink } from '../searchLink.ts';
import { Muted } from '../ui.tsx';

/** What a row of the report is for: a payee, a tag, or the payees with no tag. */
interface Line extends Omit<PayeeSpendingRow, 'payee'> {
  name: string;
  /** Finds the row's transactions, when it can. */
  query: string | null;
}

/** The row for payees without a tag. */
export const UNTAGGED = 'No tag';

/**
 * The report's payees added up by their tags, the most first. A payee with
 * two tags counts in both, so the tags can add up to more than was spent.
 */
export function byTag(rows: PayeeSpendingRow[], tagsOf: ReadonlyMap<string, string[]>): Line[] {
  const lines = new Map<string, Line>();
  for (const row of rows) {
    const tags = tagsOf.get(row.payee) ?? [];
    for (const tag of tags.length > 0 ? tags : [null]) {
      const name = tag ?? UNTAGGED;
      const line = lines.get(name) ?? {
        name,
        query: tag && clause('payee.tag', tag),
        amounts: row.amounts.map(() => 0),
        total: 0,
        count: 0,
      };
      line.amounts = line.amounts.map((amount, index) => amount + (row.amounts[index] as number));
      line.total += row.total;
      line.count += row.count;
      lines.set(name, line);
    }
  }
  return [...lines.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

type Grouping = 'payee' | 'tag';

/** Money spent with each payee, or each payee tag, the most first, a column for each month. */
export function PayeeReport() {
  const { range } = useReportRange();
  const report = usePayeeSpending(range.from, range.to);
  const payees = usePayees();
  const [search, setSearch] = useState('');
  const [grouping, setGrouping] = useState<Grouping>('payee');
  const typed = search.trim().toLowerCase();
  const data = report.data ?? { months: [], rows: [] };
  const lines: Line[] =
    grouping === 'tag'
      ? byTag(data.rows, new Map(payees.data?.map((payee) => [payee.name, payee.tags])))
      : data.rows.map(({ payee, ...row }) => ({ ...row, name: payee, query: clause('payee', payee) }));
  const shown = lines.filter((line) => line.name.toLowerCase().includes(typed));
  const { drawn, showMore } = useDrawnRows(`${grouping} ${search} ${range.from} ${range.to}`);
  const { months } = data;
  const what = grouping === 'tag' ? 'tag' : 'payee';
  // Each row's transactions over the same days.
  const transactionsOf = (query: string) => searchLink(`${query} and date >= ${range.from} and date <= ${range.to}`);

  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What went to each payee, after refunds, the most first. Income and transfers between accounts aren’t spending; a split’s parts count
        for their own payees.
      </ReportHeading>
      <Flex gap={12} align="center" wrap>
        <Segmented
          aria-label="Add up by"
          value={grouping}
          onChange={(value) => {
            setGrouping(value as Grouping);
          }}
          options={[
            { value: 'payee', label: 'Payee' },
            { value: 'tag', label: 'Payee tag' },
          ]}
        />
        <Input
          placeholder={`Find a ${what}`}
          aria-label={`Find a ${what}`}
          prefix={<SearchOutlined aria-hidden />}
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
          }}
          allowClear
          style={{ maxWidth: 320 }}
        />
      </Flex>
      {grouping === 'tag' && (
        <Muted small>A payee with more than one tag counts under each, so the tags can add up to more than was spent.</Muted>
      )}
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      {report.data && shown.length === 0 && (
        <Muted>{data.rows.length === 0 ? 'No spending between these dates.' : `No ${what}s match.`}</Muted>
      )}
      {shown.length > 0 && (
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
                <tr key={line.name} data-testid={`${what}-${line.name}`}>
                  <td className="sticky-left">
                    {line.query ? (
                      <Link to={transactionsOf(line.query)} className="category-link">
                        {line.name}
                      </Link>
                    ) : (
                      line.name
                    )}
                  </td>
                  {totals(line.amounts)}
                  <td className="num">{line.count}</td>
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
