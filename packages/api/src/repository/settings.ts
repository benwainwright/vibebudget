import * as schema from '../db/schema.ts';
import { eq, sql, and } from 'drizzle-orm';
import { type DashboardLayout, DASHBOARD_SECTIONS, type DashboardSection } from '@budget/core';
import type { Database } from '../db/client.ts';

/** Settings, and locks, which are kept with them. */
export class SettingsStore {
  constructor(private readonly db: Database) {}

  async getSetting<T>(key: string): Promise<T | null> {
    const [row] = await this.db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, key));
    return (row?.value as T | undefined) ?? null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    await this.db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  }

  /** How the home page is laid out: as saved, with any section added since put at the end. */
  async dashboardLayout(): Promise<DashboardLayout> {
    const saved = await this.getSetting<DashboardLayout>('dashboard');
    if (!saved) return { order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] };
    const known = (list: readonly string[]) =>
      list.filter((id): id is DashboardSection => DASHBOARD_SECTIONS.includes(id as DashboardSection));
    const order = known(saved.order);
    return {
      order: [...order, ...DASHBOARD_SECTIONS.filter((id) => !order.includes(id))],
      hidden: known(saved.hidden),
      categories: saved.categories,
    };
  }

  async setDashboardLayout(layout: DashboardLayout): Promise<DashboardLayout> {
    await this.setSetting('dashboard', layout);
    return this.dashboardLayout();
  }

  /**
   * Takes a lock that lasts until `until`, unless someone else holds one that
   * hasn't run out. True if it's now ours.
   */
  async claimLock(key: string, token: string, now: string, until: string): Promise<boolean> {
    const claimed = await this.db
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

  /** Lets go of a lock, if it's still ours. */
  async releaseLock(key: string, token: string): Promise<void> {
    await this.db.delete(schema.settings).where(and(eq(schema.settings.key, key), sql`${schema.settings.value}->>'token' = ${token}`));
  }
}
