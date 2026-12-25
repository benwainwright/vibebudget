import { MS_PER_DAY, toIsoDate, type IsoDate } from '@budget/core';

export const OVERLAP_DAYS = 35;

export const QUICK_OVERLAP_DAYS = 5;

export const POT_HISTORY_DAYS = 89;

export const daysBefore = (time: string, days: number): IsoDate => toIsoDate(new Date(new Date(time).getTime() - days * MS_PER_DAY));

export const earliestOf = (...dates: [IsoDate, ...IsoDate[]]): IsoDate =>
  dates.reduce((first, second) => (first < second ? first : second));

export function quickSyncFrom(lastSyncedAt: string, oldestPending: IsoDate | undefined): IsoDate {
  const usual = daysBefore(lastSyncedAt, QUICK_OVERLAP_DAYS);
  return oldestPending === undefined ? usual : earliestOf(usual, daysBefore(oldestPending, 1));
}
