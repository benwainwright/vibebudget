import { sum, type IsoDate, type Minor } from '@budget/core';
import { type StatementRow, TRANSFER_CATEGORY_ID, INCOME_CATEGORY_ID } from '@budget/core';
import * as schema from '../db/schema.ts';
import { eq, and } from 'drizzle-orm';
import { id, IMPORT_BATCH, STARTING_BALANCE_ID } from './shared.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** The setting naming, for each bank account, the account its earlier pot moves went to. */
const EARLIER_POTS = 'earlier-pot-moves';

type ImportTable = typeof schema.transactions | typeof schema.deletedImports | typeof schema.pendingTransactions;
type NewTransaction = typeof schema.transactions.$inferInsert;

/** Both sides of a move between an account and the one that holds its earlier pot moves. */
function bothSides({ importId, date, amount, payee, memo }: StatementRow, accountId: string, historyId: string): NewTransaction[] {
  const [mine, theirs] = [id(), id()];
  const shared = { date, payee, memo, categoryId: TRANSFER_CATEGORY_ID };
  return [
    { ...shared, id: mine, accountId, importId, amount, source: 'bank', transferAccountId: historyId, transferId: theirs },
    {
      ...shared,
      id: theirs,
      accountId: historyId,
      amount: -amount,
      source: 'manual',
      transferAccountId: accountId,
      transferId: mine,
      madeForTransfer: true,
    },
  ];
}

const isStartingBalance = (accountId: string) =>
  and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.importId, STARTING_BALANCE_ID));

const startingBalance = (date: IsoDate, amount: Minor) => ({
  importId: STARTING_BALANCE_ID,
  date,
  amount,
  payee: 'Starting balance',
  memo: '',
  categoryId: INCOME_CATEGORY_ID,
});

/** Making an account's history and balance match the bank's. */
export class StatementsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /**
   * What's in a bank's export of the account and not in the app: those you
   * deleted from the app, moves to and from pots (which the app keeps as
   * accounts of their own), and the rest, still pending or not.
   */
  async missingFromStatement(accountId: string, rows: readonly StatementRow[]) {
    const [kept, deleted, pending] = await Promise.all([
      this.importIdsIn(schema.transactions, accountId),
      this.importIdsIn(schema.deletedImports, accountId),
      this.importIdsIn(schema.pendingTransactions, accountId),
    ]);
    const unknown = rows.filter((row) => row.amount !== 0 && !kept.has(row.importId) && !pending.has(row.importId));
    const wanted = unknown.filter((row) => !deleted.has(row.importId));
    return {
      missing: wanted.filter((row) => !row.potTransfer),
      deleted: unknown.length - wanted.length,
      potMoves: wanted.filter((row) => row.potTransfer),
    };
  }

  private async importIdsIn(table: ImportTable, accountId: string): Promise<Set<string | null>> {
    const rows = await this.db.select({ importId: table.importId }).from(table).where(eq(table.accountId, accountId));
    return new Set(rows.map((row) => row.importId));
  }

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
    const historyId = await this.earlierPotsAccount(accountId);
    for (let start = 0; start < moves.length; start += IMPORT_BATCH) {
      const rows = moves.slice(start, start + IMPORT_BATCH).flatMap((move) => bothSides(move, accountId, historyId));
      await this.db.insert(schema.transactions).values(rows);
    }
    await this.addToHistoryStart(accountId, historyId, sum(moves.map((move) => move.amount)));
    return moves.length;
  }

  /** On the same day as the account's own starting balance, so the two cancel out in every month. */
  private async addToHistoryStart(accountId: string, historyId: string, amount: Minor): Promise<void> {
    const { transactions } = schema;
    const where = isStartingBalance(historyId);
    const [existing] = await this.db.select().from(transactions).where(where);
    if (existing) {
      const total = existing.amount + amount;
      await this.db.update(transactions).set({ amount: total }).where(where);
      return;
    }
    const date = await this.repository.accounts.firstDate(accountId, '');
    await this.db.insert(transactions).values({ ...startingBalance(date, amount), id: id(), accountId: historyId, source: 'manual' });
  }

  /** The account that holds an account's earlier pot moves, made the first time it's needed. */
  private async earlierPotsAccount(accountId: string): Promise<string> {
    const known = (await this.repository.settings.getSetting<Record<string, string>>(EARLIER_POTS)) ?? {};
    if (known[accountId]) return known[accountId];
    const { name, currency } = await this.repository.accounts.getAccount(accountId);
    const historyId = id();
    await this.db.insert(schema.accounts).values({
      id: historyId,
      name: `${name}: earlier pot moves`,
      type: 'savings',
      onBudget: true,
      currency,
      closed: true,
      hidden: true,
    });
    await this.repository.settings.setSetting(EARLIER_POTS, { ...known, [accountId]: historyId });
    return historyId;
  }

  /** Changes an account's starting balance by an amount, so its balance matches the bank's. */
  async adjustStartingBalance(accountId: string, by: number, today: string): Promise<void> {
    const { transactions } = schema;
    const where = isStartingBalance(accountId);
    const [existing] = await this.db.select().from(transactions).where(where);
    if (existing) {
      const amount = existing.amount + by;
      await this.db.update(transactions).set({ amount }).where(where);
      return;
    }
    const date = await this.repository.accounts.firstDate(accountId, today);
    await this.repository.imports.importTransactions(accountId, [startingBalance(date, by)]);
  }
}
