import { toIsoDate } from '@budget/core';
import { Grid } from 'antd';
import { useState } from 'react';
import { useCategories, useRecurring } from '../../queries/use-queries.ts';
import { inSortedOrder, isInactive } from './sorting.ts';
import { useEditedSchedule } from './useEditedSchedule.ts';
import { useScheduleChanges } from './useScheduleChanges.ts';
import { useScheduleSorting } from './useScheduleSorting.ts';

export function useRecurringPage() {
  const isNarrow = Grid.useBreakpoint().sm === false;
  const recurring = useRecurring();
  const categories = useCategories().data?.categories ?? [];
  const all = recurring.data ?? [];
  const today = toIsoDate(new Date());
  const [isFinding, setIsFinding] = useState(false);
  const [isShowingInactive, setIsShowingInactive] = useState(false);
  const { sorted, ...sorting } = useScheduleSorting();
  const shown = isShowingInactive ? all : all.filter((series) => !isInactive(series, today));
  const list = inSortedOrder(shown, sorted);
  const canReorder = sorted.key === 'order' && shown.length === all.length;
  const showing = { isFinding, setIsFinding, isShowingInactive, setIsShowingInactive };
  const table = { isNarrow, recurring, categories, today, list, canReorder, ...sorting, ...useScheduleChanges() };
  return { ...showing, ...useEditedSchedule(all), ...table };
}

export type Schedules = ReturnType<typeof useRecurringPage>;
