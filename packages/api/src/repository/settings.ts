import {
  DASHBOARD_SECTIONS,
  pairKey,
  similarPayees,
  type DashboardLayout,
  type DashboardSection,
  type PayeeSummary,
  type NotSamePayeesInput,
} from '@budget/core';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { exportData, importData, type ExportFile, type ImportSummary } from '../data-transfer.ts';
import * as schema from '../db/schema.ts';
import { type PotTransferRecord, id } from './shared.ts';
import { RuleStore } from './rules.ts';

/** The setting keeping the pairs of payees you said aren't the same. */
const NOT_SAME = 'payees-not-same';

/** Settings, locks, pot transfers, and moving everything to another copy. */
export class SettingsStore extends RuleStore {
  async getSetting<T>(key: string): Promise<T | null> {
    const [row] = await this.db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, key));
    return (row?.value as T | undefined) ?? null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    await this.db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  }

  /** Payees that look like one under several names, to merge, leaving out those you said aren't. */
  async similarPayees(): Promise<PayeeSummary[][]> {
    const [payees, notSame] = await Promise.all([this.listPayees(), this.getSetting<string[]>(NOT_SAME)]);
    return similarPayees(payees, new Set(notSame ?? []));
  }

  /**
   * Says these payees aren't one another, or that one isn't any of the
   * others, so they're no longer suggested together.
   */
  async markNotSame(input: NotSamePayeesInput): Promise<void> {
    const pairs = new Set((await this.getSetting<string[]>(NOT_SAME)) ?? []);
    const apart =
      'payee' in input
        ? input.others.map((other) => [input.payee, other] as const)
        : input.payees.flatMap((a, index) => input.payees.slice(index + 1).map((b) => [a, b] as const));
    for (const [a, b] of apart) if (a !== b) pairs.add(pairKey(a, b));
    await this.setSetting(NOT_SAME, [...pairs]);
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

  async recordPotTransfer(transfer: Omit<PotTransferRecord, 'id' | 'createdAt'>): Promise<PotTransferRecord> {
    const [row] = await this.db
      .insert(schema.potTransfers)
      .values({ id: id(), ...transfer })
      .returning();
    return row as PotTransferRecord;
  }

  /** Moves the bank took since `since`, newest first. */
  async potTransfersSince(since: string): Promise<PotTransferRecord[]> {
    return (await this.db
      .select()
      .from(schema.potTransfers)
      .where(and(eq(schema.potTransfers.status, 'done'), gte(schema.potTransfers.createdAt, since)))
      .orderBy(desc(schema.potTransfers.createdAt), desc(schema.potTransfers.id))) as PotTransferRecord[];
  }

  /** The most recent transfers, newest first. */
  async recentPotTransfers(limit: number): Promise<PotTransferRecord[]> {
    return (await this.db
      .select()
      .from(schema.potTransfers)
      .orderBy(desc(schema.potTransfers.createdAt), desc(schema.potTransfers.id))
      .limit(limit)) as PotTransferRecord[];
  }

  /** Everything in the app, for moving it to another copy. */
  exportAll(now: Date): Promise<ExportFile> {
    return exportData(this.db, now);
  }

  /** Replaces everything in the app with an export. */
  importAll(file: ExportFile): Promise<ImportSummary> {
    return importData(this.db, file);
  }
}
