import {
  sum,
  type IsoDate,
  type Minor,
  findValueIfKnown,
  requirePresent,
  type StatementRow,
  TRANSFER_CATEGORY_ID,
  INCOME_CATEGORY_ID,
} from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { eq, and } from 'drizzle-orm';
import { createId, IMPORT_BATCH, STARTING_BALANCE_ID } from './shared.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

const EARLIER_POTS = 'earlier-pot-moves';

type ImportTable = typeof schema.transactions | typeof schema.deletedImports;
type NewTransaction = typeof schema.transactions.$inferInsert;

interface BothSidesInput {
  statementRow: StatementRow;
  accountId: string;
  historyId: string;
}

function buildBothSides({ statementRow: { importId, date, amount, payee, memo }, accountId, historyId }: BothSidesInput): NewTransaction[] {
  const [mine, theirs] = [createId(), createId()];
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

const selectStartingBalance = (accountId: string) =>
  and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.importId, STARTING_BALANCE_ID));

const buildStartingBalance = (date: IsoDate, amount: Minor) => ({
  importId: STARTING_BALANCE_ID,
  date,
  amount,
  payee: 'Starting balance',
  memo: '',
  categoryId: INCOME_CATEGORY_ID,
});

interface AddToHistoryStartInput {
  accountId: string;
  historyId: string;
  amount: Minor;
}

interface StartingBalanceAdjustment {
  accountId: string;
  by: Minor;
  today: IsoDate;
}

export class StatementsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async selectMissingFromStatement(accountId: string, rows: readonly StatementRow[]) {
    const [kept, deleted] = await Promise.all([
      this.importIdsIn(schema.transactions, accountId),
      this.importIdsIn(schema.deletedImports, accountId),
    ]);
    const unknown = rows.filter((row) => row.amount !== 0 && !kept.has(row.importId));
    const wanted = unknown.filter((row) => !deleted.has(row.importId));
    return {
      missing: wanted.filter((row) => !row.potTransfer),
      deleted: unknown.length - wanted.length,
      potMoves: wanted.filter((row) => row.potTransfer),
    };
  }

  public async addEarlierPotMoves(accountId: string, moves: readonly StatementRow[]): Promise<number> {
    if (moves.length > 0) {
      await this.repository.runAtOnce(({ statements }) => statements.insertPotMoves(accountId, moves));
    }
    return moves.length;
  }

  public async adjustStartingBalance(adjustment: StartingBalanceAdjustment): Promise<void> {
    await this.repository.runAtOnce(({ statements }) => statements.addToStartingBalance(adjustment));
  }

  private async insertPotMoves(accountId: string, moves: readonly StatementRow[]): Promise<void> {
    const historyId = await this.findEarlierPotsAccount(accountId);
    for (let start = 0; start < moves.length; start += IMPORT_BATCH) {
      const rows = moves.slice(start, start + IMPORT_BATCH).flatMap((move) => buildBothSides({ statementRow: move, accountId, historyId }));
      await this.database.insert(schema.transactions).values(rows);
    }
    await this.addToHistoryStart({ accountId, historyId, amount: sum(moves.map((move) => move.amount)) });
  }

  private async addToStartingBalance({ accountId, by, today }: StartingBalanceAdjustment): Promise<void> {
    const { transactions } = schema;
    const where = selectStartingBalance(accountId);
    const [existing] = await this.database.select().from(transactions).where(where);
    if (existing) {
      const amount = existing.amount + by;
      await this.database.update(transactions).set({ amount }).where(where);
      return;
    }
    const date = await this.repository.accounts.findFirstDate(accountId, today);
    await this.repository.imports.importTransactions(accountId, [buildStartingBalance(date, by)]);
  }

  private async importIdsIn(table: ImportTable, accountId: string): Promise<Set<string | null>> {
    const rows = await this.database.select({ importId: table.importId }).from(table).where(eq(table.accountId, accountId));
    return new Set(rows.map((row) => row.importId));
  }

  private async addToHistoryStart({ accountId, historyId, amount }: AddToHistoryStartInput): Promise<void> {
    const { transactions } = schema;
    const where = selectStartingBalance(historyId);
    const [existing] = await this.database.select().from(transactions).where(where);
    if (existing) {
      const total = existing.amount + amount;
      await this.database.update(transactions).set({ amount: total }).where(where);
      return;
    }
    const date = await this.repository.accounts.findFirstDate(accountId, '');
    await this.database
      .insert(transactions)
      .values({ ...buildStartingBalance(date, amount), id: createId(), accountId: historyId, source: 'manual' });
  }

  private async findEarlierPotsAccount(accountId: string): Promise<string> {
    const known = (await this.repository.settings.getSetting<Record<string, string>>(EARLIER_POTS)) ?? {};
    const knownId = findValueIfKnown(known, accountId);
    const accounts = await this.repository.accounts.listAccounts();
    if (accounts.some(({ id }) => id === knownId)) {
      return requirePresent(knownId);
    }
    const { name, currency } = requirePresent(accounts.find(({ id }) => id === accountId));
    const historyId = createId();
    await this.database.insert(schema.accounts).values({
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
}
