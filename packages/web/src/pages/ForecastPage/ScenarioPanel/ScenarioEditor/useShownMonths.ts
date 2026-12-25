import { addMonths, monthOf, monthRange, type IsoDate } from '@budget/core';
import { Grid } from 'antd';
import { useMemo, useState } from 'react';
import { DEFAULT_MONTHS } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioPanel.tsx';

export function useShownMonths(today: IsoDate) {
  const isNarrow = Grid.useBreakpoint().md === false;
  const thisMonth = monthOf(today);
  const [count, setCount] = useState(DEFAULT_MONTHS);
  const [shown, setShown] = useState(thisMonth);
  const months = useMemo(
    () => (isNarrow ? [shown] : monthRange(thisMonth, addMonths(thisMonth, count - 1))),
    [isNarrow, shown, thisMonth, count],
  );
  return { isNarrow, thisMonth, count, setCount, shown, setShown, months };
}
