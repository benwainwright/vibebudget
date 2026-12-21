import {
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type StatementRow,
  DASHBOARD_SECTIONS,
  pairKey,
  similarPayees,
  type DashboardLayout,
  type DashboardSection,
  type PayeeSummary,
  type NotSamePayeesInput,
} from '@budget/core';
import { and, desc, eq, gte, notInArray, sql } from 'drizzle-orm';
import { exportData, importData, type ExportFile, type ImportSummary } from '../data-transfer.ts';
import * as schema from '../db/schema.ts';
import { type PotTransferRecord, id, IMPORT_BATCH, STARTING_BALANCE_ID } from './shared.ts';
import { RuleStore } from './rules.ts';

/** The setting naming, for each bank account, the account its earlier pot moves went to. */
const EARLIER_POTS = 'earlier-pot-moves';

/** The setting keeping, for each bank account, money that has left its pots and not yet arrived. */
const ON_ITS_WAY = 'money-on-its-way';

/** Money that has left an account's pots and not arrived: the account holding it, and how much from each pot. */
interface OnItsWay {
  accountId: string;
  pots: Record<string, number>;
}

/** The setting keeping the pairs of payees you said aren't the same. */
const NOT_SAME = 'payees-not-same';

/** Settings, locks, pot transfers, and moving everything to another copy. */
export class SettingsStore extends RuleStore {
  /**
   * Adds moves to and from pots from before the app kept pots as accounts, so
   * the account's running balance follows the bank's. They're transfers to a
   * closed account of their own, which starts with what went into the pots
   * overall, on the account's first day, so it ends at nothing. Its starting
   * balance and the account's (which the caller moves to match the bank) then
   * cancel out, and nothing in the budget changes. Returns how many it added.
   */
  async addEarlierPotMoves(accountId: string, moves: readonly StatementRow[]): Promise<number> {
    if (moves.length === 0) return 0;
    const account = await this.getAccount(accountId);
    const known = (await this.getSetting<Record<string, string>>(EARLIER_POTS)) ?? {};
    let historyId = known[accountId];
    if (!historyId) {
      historyId = id();
      await this.db.insert(schema.accounts).values({
        id: historyId,
        name: `${account.name}: earlier pot moves`,
        type: 'savings',
        onBudget: true,
        currency: account.currency,
        closed: true,
        hidden: true,
      });
      await this.setSetting(EARLIER_POTS, { ...known, [accountId]: historyId });
    }
    for (let start = 0; start < moves.length; start += IMPORT_BATCH) {
      const rows = moves.slice(start, start + IMPORT_BATCH).flatMap((move) => {
        const [mine, theirs] = [id(), id()];
        const side = { date: move.date, payee: move.payee, memo: move.memo, categoryId: TRANSFER_CATEGORY_ID };
        return [
          {
            ...side,
            id: mine,
            accountId,
            importId: move.importId,
            amount: move.amount,
            source: 'bank' as const,
            transferAccountId: historyId,
            transferId: theirs,
          },
          {
            ...side,
            id: theirs,
            accountId: historyId,
            amount: -move.amount,
            source: 'manual' as const,
            transferAccountId: accountId,
            transferId: mine,
            madeForTransfer: true,
          },
        ];
      });
      await this.db.insert(schema.transactions).values(rows);
    }
    // On the same day as the account's own starting balance, so the two cancel out in every month.
    const [first] = await this.db
      .select({ date: schema.transactions.date })
      .from(schema.transactions)
      .where(eq(schema.transactions.accountId, accountId))
      .orderBy(schema.transactions.date)
      .limit(1);
    const total = moves.reduce((sum, move) => sum + move.amount, 0);
    const where = and(eq(schema.transactions.accountId, historyId), eq(schema.transactions.importId, STARTING_BALANCE_ID));
    const [existing] = await this.db.select().from(schema.transactions).where(where);
    if (existing)
      await this.db
        .update(schema.transactions)
        .set({ amount: existing.amount + total })
        .where(where);
    else
      await this.db.insert(schema.transactions).values({
        id: id(),
        accountId: historyId,
        importId: STARTING_BALANCE_ID,
        date: (first as { date: string }).date,
        amount: total,
        payee: 'Starting balance',
        memo: '',
        categoryId: INCOME_CATEGORY_ID,
        source: 'manual',
      });
    return moves.length;
  }

  /**
   * Moves money that has left a pot but not reached the account, such as a
   * withdrawal from a savings pot that takes a day, to an account outside the
   * budget, as it can't be spent yet. It's made the first time, named after
   * the account.
   */
  async sendOnItsWay(accountId: string, pot: { id: string; potId: string; name: string }, amount: number, date: string) {
    const all = (await this.getSetting<Record<string, OnItsWay>>(ON_ITS_WAY)) ?? {};
    let mine = all[accountId];
    if (!mine) {
      const account = await this.getAccount(accountId);
      mine = { accountId: id(), pots: {} };
      await this.db.insert(schema.accounts).values({
        id: mine.accountId,
        name: `${account.name}: on its way`,
        type: 'savings',
        onBudget: false,
        currency: account.currency,
      });
    }
    const [out, into] = [id(), id()];
    const side = { date, memo: 'Left the pot, not arrived yet', categoryId: TRANSFER_CATEGORY_ID, source: 'manual' as const };
    await this.db.insert(schema.transactions).values([
      { ...side, id: out, accountId: pot.id, amount: -amount, payee: 'On its way', transferAccountId: mine.accountId, transferId: into },
      {
        ...side,
        id: into,
        accountId: mine.accountId,
        amount,
        payee: pot.name,
        transferAccountId: pot.id,
        transferId: out,
        madeForTransfer: true,
      },
    ]);
    mine.pots[pot.potId] = (mine.pots[pot.potId] ?? 0) + amount;
    await this.setSetting(ON_ITS_WAY, { ...all, [accountId]: mine });
  }

  /**
   * Where money arriving from a pot comes from: the money on its way, when
   * that much left the pot already, or else `fallback`, the pot's own account.
   */
  async arrivingFrom(accountId: string, potId: string, amount: number, fallback: string): Promise<string> {
    const all = (await this.getSetting<Record<string, OnItsWay>>(ON_ITS_WAY)) ?? {};
    const mine = all[accountId];
    const waiting = mine?.pots[potId] ?? 0;
    if (!mine || amount <= 0 || waiting < amount) return fallback;
    mine.pots[potId] = waiting - amount;
    await this.setSetting(ON_ITS_WAY, all);
    return mine.accountId;
  }

  /** The count of changes to the budget's data so far, which database triggers keep. */
  async dataVersion(): Promise<number> {
    // The migration that adds the table puts in its one row.
    const [row] = (await this.db.select({ version: schema.dataVersion.version }).from(schema.dataVersion)) as [{ version: number }];
    return row.version;
  }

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

  /** Notes that auto budget has started, keeping only the most recent runs. */
  async startAutoBudgetRun(run: { id: string; trigger: unknown; startedAt: string }, keep: number): Promise<void> {
    await this.db.insert(schema.autoBudgetRuns).values(run);
    const kept = this.db
      .select({ id: schema.autoBudgetRuns.id })
      .from(schema.autoBudgetRuns)
      .orderBy(desc(schema.autoBudgetRuns.startedAt), desc(schema.autoBudgetRuns.id))
      .limit(keep);
    await this.db.delete(schema.autoBudgetRuns).where(notInArray(schema.autoBudgetRuns.id, kept));
  }

  /** Notes that a run of auto budget has finished: what it did, or what went wrong. */
  async finishAutoBudgetRun(id: string, finish: { finishedAt: string; outcome: unknown; error: string | null }): Promise<void> {
    await this.db.update(schema.autoBudgetRuns).set(finish).where(eq(schema.autoBudgetRuns.id, id));
  }

  /** The most recent runs of auto budget, newest first. */
  async recentAutoBudgetRuns(limit: number) {
    return this.db
      .select()
      .from(schema.autoBudgetRuns)
      .orderBy(desc(schema.autoBudgetRuns.startedAt), desc(schema.autoBudgetRuns.id))
      .limit(limit);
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
