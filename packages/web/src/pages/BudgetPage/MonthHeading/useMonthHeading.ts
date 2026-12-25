import { addMonths, type Month } from '@budget/core';
import { useNavigate } from 'react-router';

export function useMonthHeading(month: Month) {
  const navigate = useNavigate();
  const goTo = (delta: number) => () => {
    void navigate(`/budget/${addMonths(month, delta)}`);
  };
  return { goBack: goTo(-1), goOn: goTo(1) };
}
