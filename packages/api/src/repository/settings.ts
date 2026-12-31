import * as schema from '#src/db/schema.ts';
import { eq, sql, and } from 'drizzle-orm';
import {
  type DashboardLayout,
  DASHBOARD_SECTIONS,
  DEFAULT_NOTIFICATION_SETTINGS,
  isAnyOf,
  type Month,
  type NotificationChoice,
  type NotificationKind,
  type NotificationSettings,
} from '@budget/core';
import type { Database } from '#src/db/client.ts';

const NOTIFICATIONS_KEY = 'notifications';
const MONTH_REVIEWED_KEY = 'monthReviewed';

const keepKnown = (list: readonly string[]) => list.filter((id) => isAnyOf(DASHBOARD_SECTIONS, id));

export class SettingsStore {
  public constructor(private readonly database: Database) {}

  public async getSetting<Value>(key: string): Promise<Value | null> {
    const [row] = await this.database
      .select({ value: sql<Value>`${schema.settings.value}` })
      .from(schema.settings)
      .where(eq(schema.settings.key, key));
    return row?.value ?? null;
  }

  public async setSetting(key: string, value: unknown): Promise<void> {
    await this.database.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  }

  public async getDashboardLayout(): Promise<DashboardLayout> {
    const saved = await this.getSetting<DashboardLayout>('dashboard');
    if (!saved) {
      return { order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] };
    }
    const order = keepKnown(saved.order);
    return {
      order: [...order, ...DASHBOARD_SECTIONS.filter((id) => !order.includes(id))],
      hidden: keepKnown(saved.hidden),
      categories: saved.categories,
    };
  }

  public async setDashboardLayout(layout: DashboardLayout): Promise<DashboardLayout> {
    await this.setSetting('dashboard', layout);
    return this.getDashboardLayout();
  }

  public async getNotificationSettings(): Promise<NotificationSettings> {
    return { ...DEFAULT_NOTIFICATION_SETTINGS, ...(await this.getSetting<Partial<NotificationSettings>>(NOTIFICATIONS_KEY)) };
  }

  public async setNotificationChoice(kind: NotificationKind, choice: NotificationChoice): Promise<NotificationSettings> {
    const value = { [kind]: choice };
    await this.database
      .insert(schema.settings)
      .values({ key: NOTIFICATIONS_KEY, value })
      .onConflictDoUpdate({
        target: schema.settings.key,
        set: { value: sql`${schema.settings.value} || ${JSON.stringify(value)}::jsonb` },
      });
    return this.getNotificationSettings();
  }

  public async getReviewedMonth(): Promise<Month | null> {
    return this.getSetting<Month>(MONTH_REVIEWED_KEY);
  }

  public async markReviewed(month: Month): Promise<boolean> {
    const marked = await this.database
      .insert(schema.settings)
      .values({ key: MONTH_REVIEWED_KEY, value: month })
      .onConflictDoUpdate({
        target: schema.settings.key,
        set: { value: month },
        setWhere: sql`${schema.settings.value} <> to_jsonb(${month}::text)`,
      })
      .returning({ key: schema.settings.key });
    return marked.length > 0;
  }

  public async claimLock({ key, token, now, until }: { key: string; token: string; now: string; until: string }): Promise<boolean> {
    const claimed = await this.database
      .insert(schema.settings)
      .values({ key, value: { token, until } })
      .onConflictDoUpdate({
        target: schema.settings.key,
        set: { value: { token, until } },
        setWhere: sql`${schema.settings.value}->>'until' < ${now}`,
      })
      .returning({ key: schema.settings.key });
    return claimed.length > 0;
  }

  public async releaseLock(key: string, token: string): Promise<void> {
    await this.database
      .delete(schema.settings)
      .where(and(eq(schema.settings.key, key), sql`${schema.settings.value}->>'token' = ${token}`));
  }
}
