import { required, MS_PER_DAY, toIsoDate, type IsoDate, inTextOrder } from '@budget/core';
import type { PendingPayment } from '#src/repository/pending.ts';

export const OVERLAP_DAYS = 35;

export const QUICK_OVERLAP_DAYS = 5;

export const POT_HISTORY_DAYS = 89;

export const daysBefore = (time: string, days: number): IsoDate => toIsoDate(new Date(new Date(time).getTime() - days * MS_PER_DAY));

export const earliestOf = (...dates: [IsoDate, ...IsoDate[]]): IsoDate => required(dates.toSorted(inTextOrder)[0]);

export const pendingIn = (waiting: readonly PendingPayment[], accountId: string): PendingPayment[] =>
  waiting.filter((payment) => payment.accountId === accountId);

const oldestPending = (waiting: readonly PendingPayment[]): IsoDate | undefined =>
  waiting.map((payment) => payment.date).toSorted(inTextOrder)[0];

export function quickSyncFrom(lastSyncedAt: string, waiting: readonly PendingPayment[]): IsoDate {
  const usual = daysBefore(lastSyncedAt, QUICK_OVERLAP_DAYS);
  const oldest = oldestPending(waiting);
  return oldest === undefined ? usual : earliestOf(usual, daysBefore(oldest, 1));
}
