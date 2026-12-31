import { requirePresent, MS_PER_DAY, toIsoDate, type IsoDate, compareText } from '@budget/core';
import type { PendingPayment } from '#src/repository/pending.ts';

export const OVERLAP_DAYS = 35;

export const QUICK_OVERLAP_DAYS = 5;

export const POT_HISTORY_DAYS = 89;

export const subtractDays = (time: string, days: number): IsoDate => toIsoDate(new Date(new Date(time).getTime() - days * MS_PER_DAY));

export const pickEarliest = (...dates: [IsoDate, ...IsoDate[]]): IsoDate => requirePresent(dates.toSorted(compareText)[0]);

export const listPendingIn = (waiting: readonly PendingPayment[], accountId: string): PendingPayment[] =>
  waiting.filter((payment) => payment.accountId === accountId);

const findOldestPending = (waiting: readonly PendingPayment[]): IsoDate | undefined =>
  waiting.map((payment) => payment.date).toSorted(compareText)[0];

export function findQuickSyncStart(lastSyncedAt: string, waiting: readonly PendingPayment[]): IsoDate {
  const usual = subtractDays(lastSyncedAt, QUICK_OVERLAP_DAYS);
  const oldest = findOldestPending(waiting);
  return oldest === undefined ? usual : pickEarliest(usual, subtractDays(oldest, 1));
}
