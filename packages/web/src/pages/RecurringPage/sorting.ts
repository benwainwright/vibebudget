import { type RecurringSummary, dateBounds, boundedQuery, toIsoDate } from '@budget/core';

export const isInactive = (series: RecurringSummary, today: string) => {
  const end = dateBounds(series.query).to;
  return (
    (end !== null && end <= today) ||
    (series.nextDue === null && (series.lastDate !== null || end !== null || series.settledByHand?.dismissed === true))
  );
};

export const endedToday = (query: string) => boundedQuery({ query, from: null, to: toIsoDate(new Date()) });

export type SortKey = 'order' | 'name' | 'last' | 'next';

export type Sorted = { key: SortKey; order: 'ascend' | 'descend' };

const byDate = ({ a: left, b: right, order }: { a: string | null; b: string | null; order: Sorted['order'] }) => {
  const missing = order === 'ascend' ? '9999-12-31' : '';
  const [first, second] = [left, right].map((date) => date ?? missing) as [string, string];
  return first.localeCompare(second);
};

export const COMPARE: Record<Exclude<SortKey, 'order'>, (a: RecurringSummary, b: RecurringSummary, order: Sorted['order']) => number> = {
  name: (first, second) => first.name.localeCompare(second.name),
  last: (first, second, order) => byDate({ a: first.lastDate, b: second.lastDate, order }),
  next: (first, second, order) => byDate({ a: first.nextDue, b: second.nextDue, order }),
};
