import type { NotificationKind } from '@budget/core';

export const WARNING_CARDS = ['overspent', 'bills', 'forecast', 'uncategorised', 'prices'] as const;

export type WarningCard = (typeof WARNING_CARDS)[number];

export interface Warning {
  keys: string[];
  title: string;
  body: string;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushMessage {
  card: NotificationKind;
  title: string;
  body: string;
  url: string;
}

export interface PushDelivery {
  subscription: PushSubscriptionRecord;
  payload: string;
  origin: string;
}

export type PushSender = (delivery: PushDelivery) => Promise<void>;
