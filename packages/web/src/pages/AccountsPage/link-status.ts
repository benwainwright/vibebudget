import { datePartOf, daysBetween, hasText, toIsoDate, type Account } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';

const DAYS_OF_NOTICE = 14;

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

interface LinkStatus {
  text: string;
  isUrgent: boolean;
}

const isSoon = (iso: string, now: Date) => daysBetween(toIsoDate(now), toIsoDate(new Date(iso))) <= DAYS_OF_NOTICE;

export function linkStatus(bank: NonNullable<Account['bank']>, now: Date): LinkStatus {
  if (bank.status === 'expired') {
    return { text: 'Reconnect needed', isUrgent: true };
  }
  if (hasText(bank.accessExpiresAt) && isSoon(bank.accessExpiresAt, now)) {
    return { text: `Reconnect by ${formatDate(datePartOf(bank.accessExpiresAt))}`, isUrgent: true };
  }
  return { text: hasText(bank.lastSyncedAt) ? `Synced ${formatTime(bank.lastSyncedAt)}` : 'Not synced yet', isUrgent: false };
}
