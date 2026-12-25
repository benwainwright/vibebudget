import { MS_PER_DAY, toIsoDate, type IsoDate } from '@budget/core';

/**
 * Re-fetch this far before the last sync to catch transactions that booked
 * late. Monzo dates a card payment when it was made, but it's only imported once it
 * settles, which can take a couple of weeks (hotels, car hire); anything
 * already imported is skipped, so a long look-back costs nothing but time.
 */
export const OVERLAP_DAYS = 35;

/**
 * How far a quick sync goes back before the last one, unless a payment that
 * was pending then is older. Longer than POT_PAYMENT_DAYS, so a bill and the
 * move out of the pot that paid it are both listed.
 */
export const QUICK_OVERLAP_DAYS = 5;

/** Monzo only shares the last 90 days once an account has been linked for five minutes. */
export const POT_HISTORY_DAYS = 89;

/** The day `days` before a date or time. */
export const daysBefore = (time: string, days: number): IsoDate => toIsoDate(new Date(new Date(time).getTime() - days * MS_PER_DAY));

export const earliestOf = (...dates: [IsoDate, ...IsoDate[]]): IsoDate => dates.reduce((a, b) => (a < b ? a : b));

/** Where a quick sync starts, to list what's new and settle what was pending. */
export function quickSyncFrom(lastSyncedAt: string, oldestPending: IsoDate | undefined): IsoDate {
  const usual = daysBefore(lastSyncedAt, QUICK_OVERLAP_DAYS);
  // A day early, as the app dates payments by UK time and the bank is asked in UTC.
  return oldestPending === undefined ? usual : earliestOf(usual, daysBefore(oldestPending, 1));
}
