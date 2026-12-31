import { findDateBounds, type IsoDate, type RecurringSummary } from '@budget/core';

export const isInactive = (series: RecurringSummary, today: IsoDate): boolean => {
  const end = findDateBounds(series.query).to;
  return (
    (end !== null && end <= today) ||
    (series.nextDue === null && (series.lastDate !== null || end !== null || series.settledByHand?.dismissed === true))
  );
};
