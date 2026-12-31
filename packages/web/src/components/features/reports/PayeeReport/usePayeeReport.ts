import { useReportRange } from '#src/components/features/reports/useReportRange.ts';
import { usePayeeSpending, usePayees } from '#src/queries/use-queries.ts';
import { useState } from 'react';
import { type Line, groupByTag } from './by-tag.ts';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { getClause, searchLink } from '#src/lib/search-link.ts';
import { useDrawnRows } from '#src/components/core/MoreRows/useDrawnRows.ts';

type Grouping = 'payee' | 'tag';

function usePayeeLines(grouping: Grouping) {
  const { range } = useReportRange();
  const report = usePayeeSpending(range.from, range.to);
  const payees = usePayees();
  const needed = grouping === 'tag' ? [report, payees] : [report];
  const error = findLoadError(...needed);
  const isLoading = !error && needed.some(({ isPending }) => isPending);
  const data = report.data ?? { months: [], rows: [] };
  const lines: Line[] =
    grouping === 'tag'
      ? groupByTag(data.rows, new Map(payees.data?.map((payee) => [payee.name, payee.tags])))
      : data.rows.map(({ payee, ...row }) => ({ ...row, name: payee, query: getClause('payee', payee) }));
  const isReady = !error && !isLoading;
  return { range, lines: isReady ? lines : [], loaded: { error, isLoading, isReady, isOutdated: report.isPlaceholderData, data } };
}

export function usePayeeReport() {
  const [search, setSearch] = useState('');
  const [grouping, setGrouping] = useState<Grouping>('payee');
  const { range, lines, loaded } = usePayeeLines(grouping);
  const typed = search.trim().toLowerCase();
  const shown = lines.filter((line) => line.name.toLowerCase().includes(typed));
  const { drawn, showMore } = useDrawnRows(`${grouping} ${search} ${range.from} ${range.to}`);
  const { months } = loaded.data;
  const what = grouping === 'tag' ? 'tag' : 'payee';
  const linkTo = (query: string) => searchLink(`${query} and date >= ${range.from} and date <= ${range.to}`);
  return { ...loaded, search, setSearch, grouping, setGrouping, shown, drawn, showMore, months, what, linkTo };
}
