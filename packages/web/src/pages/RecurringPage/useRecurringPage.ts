import { findToday } from '#src/lib/find-today.ts';
import { useState } from 'react';
import { useFirstRows } from '#src/components/core/FirstRows/useFirstRows.ts';
import { useCategories, useRecurring } from '#src/queries/use-queries.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { isInactive } from '#src/lib/inactive-schedule.ts';
import { useSorting } from '#src/lib/useSorting.ts';
import { sortPayments, SORT_KEYS, UNSORTED } from './sorting.ts';
import { useEditedSchedule } from './useEditedSchedule.ts';
import { useScheduleChanges } from './useScheduleChanges.ts';

const ROWS_ON_SCREEN = 10;

export function useRecurringPage() {
  const isNarrow = !useIsAtLeast('laptop');
  const isPhone = !useIsAtLeast('sm');
  const recurring = useRecurring();
  const categories = useCategories().data?.categories ?? [];
  const all = recurring.data ?? [];
  const today = findToday();
  const [isFinding, setIsFinding] = useState(false);
  const [isShowingInactive, setIsShowingInactive] = useState(false);
  const { sorted, ...sorting } = useSorting(SORT_KEYS, UNSORTED);
  const shown = isShowingInactive ? all : all.filter((series) => !isInactive(series, today));
  const list = sortPayments(shown, sorted);
  const drawn = useFirstRows({ items: list, count: ROWS_ON_SCREEN });
  const canReorder = sorted.key === 'order' && shown.length === all.length;
  const showing = { isFinding, setIsFinding, isShowingInactive, setIsShowingInactive };
  const table = { isNarrow, isPhone, recurring, categories, today, list, drawn, canReorder, ...sorting, ...useScheduleChanges() };
  return { ...showing, ...useEditedSchedule(all), ...table };
}

export type Schedules = ReturnType<typeof useRecurringPage>;
