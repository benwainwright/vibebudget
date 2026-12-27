import * as schema from '#src/db/schema.ts';
import { eq, sql, and } from 'drizzle-orm';
import {
  type DashboardLayout,
  DASHBOARD_SECTIONS,
  DEFAULT_NOTIFICATION_SETTINGS,
  isAnyOf,
  type NotificationChoice,
  type NotificationKind,
  type NotificationSettings,
} from '@budget/core';
import type { Database } from '#src/db/client.ts';

const NOTIFICATIONS_KEY = 'notifications';

export class SettingsStore {
  public constructor(private readonly database: Database) {}

  public async getSetting<T>(key: string): Promise<T | null> {
    const [row] = await this.database
      .select({ value: sql<T>`${schema.settings.value}` })
      .from(schema.settings)
      .where(eq(schema.settings.key, key));
    return row?.value ?? null;
  }

  public async setSetting(key: string, value: unknown): Promise<void> {
    await this.database
      .insert(schema.settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  }

  public async dashboardLayout(): Promise<DashboardLayout> {
    const saved = await this.getSetting<DashboardLayout>('dashboard');
    if (!saved) {
      return { order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] };
    }
    const known = (list: readonly string[]) => list.filter((id) => isAnyOf(DASHBOARD_SECTIONS, id));
    const order = known(saved.order);
    return {
      order: [...order, ...DASHBOARD_SECTIONS.filter((id) => !order.includes(id))],
      hidden: known(saved.hidden),
      categories: saved.categories,
    };
  }

  public async setDashboardLayout(layout: DashboardLayout): Promise<DashboardLayout> {
    await this.setSetting('dashboard', layout);
    return this.dashboardLayout();
  }

  public async notificationSettings(): Promise<NotificationSettings> {
    return {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...(await this.getSetting<Partial<NotificationSettings>>(NOTIFICATIONS_KEY)),
    };
  }

  public async setNotificationChoice(
    kind: NotificationKind,
    choice: NotificationChoice,
  ): Promise<NotificationSettings> {
    const settings = { ...(await this.notificationSettings()), [kind]: choice };
    await this.setSetting(NOTIFICATIONS_KEY, settings);
    return settings;
  }

  public async claimLock({
    key,
    token,
    now,
    until,
  }: {
    key: string;
    token: string;
    now: string;
    until: string;
  }): Promise<boolean> {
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
