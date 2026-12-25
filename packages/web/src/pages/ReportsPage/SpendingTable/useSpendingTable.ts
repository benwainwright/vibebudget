import { useReportRange } from '../../../components/ReportRangePicker/useReportRange.ts';
import { useSpending, useCategories } from '../../../queries/use-queries.ts';
import { useState } from 'react';
import { type ActivityOf } from '../../../components/ActivityPanel/ActivityPanel.tsx';
import { incomeRows, arrange, add, type Section } from './arrange.ts';
import { formatMonth, lastDayOf, type Month, type ReportKind } from '@budget/core';
import { formatDate } from '../../../lib/format.ts';

interface Drilled {
  kind: ReportKind;
  name: string;
  items: Section['rows'];
}

type Range = ReturnType<typeof useReportRange>['range'];

const datesText = ({ from, to }: Range, month: Month | null) =>
  month === null ? `${formatDate(from)} to ${formatDate(to)}` : formatMonth(month);

const datesIn = ({ from, to }: Range, month: Month | null): Pick<Range, 'from' | 'to'> => {
  if (month === null) {
    return { from, to };
  }
  const [first, last] = [`${month}-01`, lastDayOf(month)];
  return { from: first > from ? first : from, to: last < to ? last : to };
};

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
  const drill = ({ kind, name, items }: Drilled) => ({
    name,
    months,
    open: (month: Month | null) => {
      setOpened({
        kind,
        title: `${name}, ${datesText(range, month)}`,
        ...datesIn(range, month),
        categories: items.map((item) => ({ id: item.row.categoryId, name: item.name })),
      });
    },
  });
  const close = () => {
    setOpened(null);
  };
  return { report, opened, close, months, income, sections, isAny, spent, left, drill };
}
