import { addMonths, getMonthOf, listMonths, type IsoDate } from '@budget/core';
import { useState } from 'react';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

const DEFAULT_MONTHS = 12;

export function useShownMonths(today: IsoDate) {
  const isNarrow = !useIsAtLeast('md');
  const thisMonth = getMonthOf(today);
  const [count, setCount] = useState(DEFAULT_MONTHS);
  const [shown, setShown] = useState(thisMonth);
  const months = isNarrow ? [shown] : listMonths(thisMonth, addMonths(thisMonth, count - 1));
  return { isNarrow, thisMonth, count, setCount, shown, setShown, months };
}
