import { addMonths, monthOf, monthRange, type IsoDate } from '@budget/core';
import { Grid } from 'antd';
import { useState } from 'react';

const DEFAULT_MONTHS = 12;

export function useShownMonths(today: IsoDate) {
  const isNarrow = Grid.useBreakpoint().md === false;
  const thisMonth = monthOf(today);
  const [count, setCount] = useState(DEFAULT_MONTHS);
  const [shown, setShown] = useState(thisMonth);
  const months = isNarrow ? [shown] : monthRange(thisMonth, addMonths(thisMonth, count - 1));
  return { isNarrow, thisMonth, count, setCount, shown, setShown, months };
}
