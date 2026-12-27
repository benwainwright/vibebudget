import { recordOf, valueFor } from './lookup.ts';

export const NOTIFICATION_KINDS = [
  'overspent',
  'bills',
  'forecast',
  'uncategorised',
  'autoBudget',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface NotificationChoice {
  notify: boolean;
  badge: boolean;
}

export type NotificationSettings = Record<NotificationKind, NotificationChoice>;

export type NotificationCounts = Record<NotificationKind, number>;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = recordOf(
  NOTIFICATION_KINDS,
  () => ({ notify: true, badge: true }),
);

const kindsOnBadge = (settings: NotificationSettings) =>
  NOTIFICATION_KINDS.filter((kind) => valueFor(settings, kind).badge);

export const isBadgeUsed = (settings: NotificationSettings): boolean =>
  kindsOnBadge(settings).length > 0;

export const badgeCount = (settings: NotificationSettings, counts: NotificationCounts): number =>
  kindsOnBadge(settings).reduce((total, kind) => total + valueFor(counts, kind), 0);
