import { recordOf, getValue } from './lookup.ts';

export const NOTIFICATION_KINDS = ['overspent', 'bills', 'forecast', 'uncategorised', 'prices', 'autoBudget'] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface NotificationChoice {
  notify: boolean;
  badge: boolean;
}

export type NotificationSettings = Record<NotificationKind, NotificationChoice>;

export type NotificationCounts = Record<NotificationKind, number>;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = recordOf(NOTIFICATION_KINDS, () => ({ notify: true, badge: true }));

const listKindsOnBadge = (settings: NotificationSettings) => NOTIFICATION_KINDS.filter((kind) => getValue(settings, kind).badge);

export const isBadgeUsed = (settings: NotificationSettings): boolean => listKindsOnBadge(settings).length > 0;

export const computeBadgeCount = (settings: NotificationSettings, counts: NotificationCounts): number =>
  listKindsOnBadge(settings).reduce((total, kind) => total + getValue(counts, kind), 0);
