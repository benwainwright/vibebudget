import { useReportRange } from '../../../components/ReportRangePicker/useReportRange.ts';
import { useSpending, useCategories } from '../../../queries/use-queries.ts';
import { useState } from 'react';
import { type ActivityOf } from '../../../components/ActivityPanel/ActivityPanel.tsx';
import { incomeRows, arrange, add, type Section } from './arrange.ts';
import { type ReportKind, formatMonth, lastDayOf } from '@budget/core';
import { formatDate } from '../../../lib/format.ts';

export function useSpendingTable() {
  const { range } = useReportRange();
  const report = useSpending(range.from, range.to);
  const categories = useCategories();
  const [opened, setOpened] = useState<ActivityOf | null>(null);
  const data = report.data ?? { months: [], rows: [], income: [] };
  const months = data.months;
  const income = incomeRows(data.income);
  const sections = arrange({ rows: data.rows, groups: categories.data?.groups ?? [], categories: categories.data?.categories ?? [] });
  const isAny = income.length + sections.length > 0;
  const spent = add(data.rows, months.length);
  const left = add(data.income, months.length).map((amount, index) => amount - (spent.at(index) as number));
  const allDates = `${formatDate(range.from)} to ${formatDate(range.to)}`;
  const drill = ({ kind, name, items }: { kind: ReportKind; name: string; items: Section['rows'] }) => ({
    name,
    months,
    open: (month: string | null) => {
      setOpened({
        kind,
        title: `${name}, ${month === null ? allDates : formatMonth(month)}`,
        from: month !== null && `${month}-01` > range.from ? `${month}-01` : range.from,
        to: month !== null && lastDayOf(month) < range.to ? lastDayOf(month) : range.to,
        categories: items.map((item) => ({ id: item.row.categoryId, name: item.name })),
      });
    },
  });
  return { report, opened, setOpened, months, income, sections, isAny, spent, left, drill };
}
