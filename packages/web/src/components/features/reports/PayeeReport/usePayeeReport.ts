import { useReportRange } from '#src/components/features/reports/useReportRange.ts';
import { usePayeeSpending, usePayees } from '#src/queries/use-queries.ts';
import { useState } from 'react';
import { type Line, groupByTag } from './by-tag.ts';
import { getClause, searchLink } from '#src/lib/search-link.ts';
import { useDrawnRows } from '#src/components/core/MoreRows/useDrawnRows.ts';

export function usePayeeReport() {
  const { range } = useReportRange();
  const report = usePayeeSpending(range.from, range.to);
  const payees = usePayees();
  const [search, setSearch] = useState('');
  const [grouping, setGrouping] = useState<'payee' | 'tag'>('payee');
  const typed = search.trim().toLowerCase();
  const data = report.data ?? { months: [], rows: [] };
  const lines: Line[] =
    grouping === 'tag'
      ? groupByTag(data.rows, new Map(payees.data?.map((payee) => [payee.name, payee.tags])))
      : data.rows.map(({ payee, ...row }) => ({ ...row, name: payee, query: getClause('payee', payee) }));
  const shown = lines.filter((line) => line.name.toLowerCase().includes(typed));
  const { drawn, showMore } = useDrawnRows(`${grouping} ${search} ${range.from} ${range.to}`);
  const { months } = data;
  const what = grouping === 'tag' ? 'tag' : 'payee';
  const linkTo = (query: string) => searchLink(`${query} and date >= ${range.from} and date <= ${range.to}`);
  return { report, search, setSearch, grouping, setGrouping, data, shown, drawn, showMore, months, what, linkTo };
}
