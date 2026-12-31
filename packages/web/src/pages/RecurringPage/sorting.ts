import { findToday } from '#src/lib/find-today.ts';
import { type RecurringSummary, findDateBounds, formatBoundedQuery } from '@budget/core';
import type { Sorted } from '#src/lib/useSorting.ts';

export const isInactive = (series: RecurringSummary, today: string) => {
  const end = findDateBounds(series.query).to;
  return (
    (end !== null && end <= today) ||
    (series.nextDue === null && (series.lastDate !== null || end !== null || series.settledByHand?.dismissed === true))
  );
};

export const describeEndedToday = (query: string) => formatBoundedQuery({ query, from: null, to: findToday() });

export const SORT_KEYS = ['order', 'name', 'last', 'next'] as const;

type SortKey = (typeof SORT_KEYS)[number];

type ScheduleOrder = Sorted<SortKey>;

export const UNSORTED: ScheduleOrder = { key: 'order', order: 'ascend' };

const LATEST = '9999-12-31';

const describeSortedText = ({ name, lastDate, nextDue }: RecurringSummary, { key, order }: ScheduleOrder): string => {
  if (key === 'name') {
    return name;
  }
  return (key === 'last' ? lastDate : nextDue) ?? (order === 'ascend' ? LATEST : '');
};

export function sortPayments(list: RecurringSummary[], sorted: ScheduleOrder): RecurringSummary[] {
  if (sorted.key === 'order') {
    return list;
  }
  const direction = sorted.order === 'ascend' ? 1 : -1;
  return list.toSorted((first, second) => describeSortedText(first, sorted).localeCompare(describeSortedText(second, sorted)) * direction);
}
