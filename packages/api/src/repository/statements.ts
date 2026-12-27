import { sum, type IsoDate, type Minor, valueIfKnown, hasText } from '@budget/core';
import { type StatementRow, TRANSFER_CATEGORY_ID, INCOME_CATEGORY_ID } from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { eq, and } from 'drizzle-orm';
import { id, IMPORT_BATCH, STARTING_BALANCE_ID } from './shared.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

const EARLIER_POTS = 'earlier-pot-moves';

type ImportTable =
  typeof schema.transactions | typeof schema.deletedImports | typeof schema.pendingTransactions;
type NewTransaction = typeof schema.transactions.$inferInsert;

interface BothSidesInput {
  statementRow: StatementRow;
  accountId: string;
  historyId: string;
}

function bothSides({
  statementRow: { importId, date, amount, payee, memo },
  accountId,
  historyId,
}: BothSidesInput): NewTransaction[] {
  const [mine, theirs] = [id(), id()];
  const shared = { date, payee, memo, categoryId: TRANSFER_CATEGORY_ID };
  return [
    {
      ...shared,
      id: mine,
      accountId,
      importId,
      amount,
      source: 'bank',
      transferAccountId: historyId,
      transferId: theirs,
    },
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

const startingBalanceOf = (accountId: string) =>
  and(
    eq(schema.transactions.accountId, accountId),
    eq(schema.transactions.importId, STARTING_BALANCE_ID),
  );

const startingBalance = (date: IsoDate, amount: Minor) => ({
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

export class StatementsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async missingFromStatement(accountId: string, rows: readonly StatementRow[]) {
    const [kept, deleted, pending] = await Promise.all([
      this.importIdsIn(schema.transactions, accountId),
      this.importIdsIn(schema.deletedImports, accountId),
      this.importIdsIn(schema.pendingTransactions, accountId),
    ]);
    const unknown = rows.filter(
      (row) => row.amount !== 0 && !kept.has(row.importId) && !pending.has(row.importId),
    );
    const wanted = unknown.filter((row) => !deleted.has(row.importId));
    return {
      missing: wanted.filter((row) => !row.potTransfer),
      deleted: unknown.length - wanted.length,
      potMoves: wanted.filter((row) => row.potTransfer),
    };
  }

  public async addEarlierPotMoves(
    accountId: string,
    moves: readonly StatementRow[],
  ): Promise<number> {
    if (moves.length === 0) {
      return 0;
    }
    const historyId = await this.earlierPotsAccount(accountId);
    for (let start = 0; start < moves.length; start += IMPORT_BATCH) {
      const rows = moves
        .slice(start, start + IMPORT_BATCH)
        .flatMap((move) => bothSides({ statementRow: move, accountId, historyId }));
      await this.database.insert(schema.transactions).values(rows);
    }
    await this.addToHistoryStart({
      accountId,
      historyId,
      amount: sum(moves.map((move) => move.amount)),
    });
    return moves.length;
  }

  public async adjustStartingBalance({
    accountId,
    by,
    today,
  }: {
    accountId: string;
    by: number;
    today: string;
  }): Promise<void> {
    const { transactions } = schema;
    const where = startingBalanceOf(accountId);
    const [existing] = await this.database.select().from(transactions).where(where);
    if (existing) {
      const amount = existing.amount + by;
      await this.database.update(transactions).set({ amount }).where(where);
      return;
    }
    const date = await this.repository.accounts.firstDate(accountId, today);
    await this.repository.imports.importTransactions(accountId, [startingBalance(date, by)]);
  }

  private async importIdsIn(table: ImportTable, accountId: string): Promise<Set<string | null>> {
    const rows = await this.database
      .select({ importId: table.importId })
      .from(table)
      .where(eq(table.accountId, accountId));
    return new Set(rows.map((row) => row.importId));
  }

  private async addToHistoryStart({
    accountId,
    historyId,
    amount,
  }: AddToHistoryStartInput): Promise<void> {
    const { transactions } = schema;
    const where = startingBalanceOf(historyId);
    const [existing] = await this.database.select().from(transactions).where(where);
    if (existing) {
      const total = existing.amount + amount;
      await this.database.update(transactions).set({ amount: total }).where(where);
      return;
    }
    const date = await this.repository.accounts.firstDate(accountId, '');
    await this.database
      .insert(transactions)
      .values({
        ...startingBalance(date, amount),
        id: id(),
        accountId: historyId,
        source: 'manual',
      });
  }

  private async earlierPotsAccount(accountId: string): Promise<string> {
    const known =
      (await this.repository.settings.getSetting<Record<string, string>>(EARLIER_POTS)) ?? {};
    const knownId = valueIfKnown(known, accountId);
    if (hasText(knownId)) {
      return knownId;
    }
    const { name, currency } = await this.repository.accounts.getAccount(accountId);
    const historyId = id();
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
