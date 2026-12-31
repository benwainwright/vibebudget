import { getDatePartOf, computeDaysBetween, hasText, toIsoDate, type Account } from '@budget/core';
import { formatDate, formatDayAndTime } from '#src/lib/format.ts';

const DAYS_OF_NOTICE = 14;

interface LinkStatus {
  text: string;
  isUrgent: boolean;
}

const isSoon = (iso: string, now: Date) => computeDaysBetween(toIsoDate(now), toIsoDate(new Date(iso))) <= DAYS_OF_NOTICE;

export function linkStatus(bank: NonNullable<Account['bank']>, now = new Date()): LinkStatus {
  if (bank.status === 'expired') {
    return { text: 'Reconnect needed', isUrgent: true };
  }
  if (hasText(bank.accessExpiresAt) && isSoon(bank.accessExpiresAt, now)) {
    return { text: `Reconnect by ${formatDate(getDatePartOf(bank.accessExpiresAt))}`, isUrgent: true };
  }
  return { text: hasText(bank.lastSyncedAt) ? `Synced ${formatDayAndTime(bank.lastSyncedAt)}` : 'Not synced yet', isUrgent: false };
}
