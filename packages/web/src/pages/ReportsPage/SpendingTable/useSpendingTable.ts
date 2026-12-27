import { isAwaited } from '#src/lib/is-awaited.ts';
import { useFirstRows } from '#src/components/core/FirstRows/useFirstRows.ts';
import { useReportRange } from '#src/components/features/reports/useReportRange.ts';
import { useSpending, useCategories } from '#src/queries/use-queries.ts';
import { useState } from 'react';
import { type ActivityOf } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';
import { incomeRows, arrange, add, type Section } from './arrange.ts';
import { required, formatMonth, lastDayOf, type Month, type ReportKind } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';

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

const ROWS_ON_SCREEN = 20;

export function useSpendingTable() {
  const { range } = useReportRange();
  const report = useSpending(range.from, range.to);
  const categories = useCategories();
  const [opened, setOpened] = useState<ActivityOf | null>(null);
  const isLoading = report.isPending || isAwaited(categories);
  const { months, ...data } = (isLoading ? undefined : report.data) ?? {
    months: [],
    rows: [],
    income: [],
  };
  const income = incomeRows(data.income);
  const sections = arrange({
    rows: data.rows,
    groups: categories.data?.groups ?? [],
    categories: categories.data?.categories ?? [],
  });
  const isAny = income.length + sections.length > 0;
  const spent = add(data.rows, months.length);
  const left = add(data.income, months.length).map(
    (amount, index) => amount - required(spent.at(index)),
  );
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
  const drawn = useFirstRows({
    items: sections,
    count: ROWS_ON_SCREEN,
    rowsIn: (section) => section.rows.length + 1,
  });
  return {
    report,
    isLoading,
    opened,
    close,
    months,
    income,
    sections: drawn,
    isAny,
    spent,
    left,
    drill,
  };
}
