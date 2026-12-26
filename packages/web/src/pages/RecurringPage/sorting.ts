import { type RecurringSummary, dateBounds, boundedQuery, toIsoDate } from '@budget/core';

export const isInactive = (series: RecurringSummary, today: string) => {
  const end = dateBounds(series.query).to;
  return (
    (end !== null && end <= today) ||
    (series.nextDue === null && (series.lastDate !== null || end !== null || series.settledByHand?.dismissed === true))
  );
};

export const endedToday = (query: string) => boundedQuery({ query, from: null, to: toIsoDate(new Date()) });

export const SORT_KEYS = ['order', 'name', 'last', 'next'] as const;

export type SortKey = (typeof SORT_KEYS)[number];

export interface Sorted {
  key: SortKey;
  order: 'ascend' | 'descend';
}

const LATEST = '9999-12-31';

const sortedText = ({ name, lastDate, nextDue }: RecurringSummary, { key, order }: Sorted): string => {
  if (key === 'name') {
    return name;
  }
  return (key === 'last' ? lastDate : nextDue) ?? (order === 'ascend' ? LATEST : '');
};

export function inSortedOrder(list: RecurringSummary[], sorted: Sorted): RecurringSummary[] {
  if (sorted.key === 'order') {
    return list;
  }
  const direction = sorted.order === 'ascend' ? 1 : -1;
  return list.toSorted((first, second) => sortedText(first, sorted).localeCompare(sortedText(second, sorted)) * direction);
}
