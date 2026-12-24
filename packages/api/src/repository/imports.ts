import {
  fitSplits,
  isPaid,
  originalPayee,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  INCOME_CATEGORY_ID,
  type PaymentPart,
  type Split,
  type StatementRow,
  type Transaction,
} from '@budget/core';
import { NotFoundError } from '../errors.ts';
import { and, asc, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import {
  type ImportedTransaction,
  STARTING_BALANCE_ID,
  type PendingKey,
  type TransactionLinks,
  TRANSFER_MATCH_DAYS,
  daysApart,
  id,
  ON_BOOKS,
  IMPORT_BATCH,
} from './shared.ts';
import { TypedInStore } from './typed-in.ts';

/** A part of a planned split, as a part of a transaction. */
export const wholePart = (part: PaymentPart): Split => ({ ...part, payee: '', transferAccountId: null });

/** Bringing in transactions from the bank, and what rules chose for them. */
export class ImportStore extends TypedInStore {
  /**
   * The category most recently used for each of these payees (in lower case),
   * for auto-categorising imports. Only the payees asked about, one row each,
   * so a sync or webhook doesn't read every transaction there has ever been.
   */
  async payeeCategories(payees: readonly string[]): Promise<Map<string, string>> {
    const wanted = [...new Set(payees.map((payee) => payee.toLowerCase()).filter((payee) => payee !== ''))];
    if (wanted.length === 0) return new Map();
    const rows = await this.db
      .selectDistinctOn([sql`lower(${schema.transactions.payee})`], {
        payee: sql<string>`lower(${schema.transactions.payee})`,
        categoryId: schema.transactions.categoryId,
      })
      .from(schema.transactions)
      .where(
        and(
          // A transfer needs its other account, which a payee's last category doesn't say.
          sql`${schema.transactions.categoryId} is not null and ${schema.transactions.categoryId} not in (${SPLIT_CATEGORY_ID}, ${TRANSFER_CATEGORY_ID})`,
          // One parameter however many there are, written as a Postgres array.
          sql`lower(${schema.transactions.payee}) = any(${`{${wanted.map((payee) => `"${payee.replace(/["\\]/g, '\\$&')}"`).join(',')}}`}::text[])`,
        ),
      )
      .orderBy(sql`lower(${schema.transactions.payee})`, desc(schema.transactions.date), desc(schema.transactions.createdAt));
    return new Map(rows.map((row) => [row.payee, row.categoryId as string]));
  }

  /**
   * The category of the last other transaction to this transaction's payee,
   * up to its date: what auto-categorising by payee would have given it.
   */
  async previousPayeeCategory(transaction: Pick<Transaction, 'id' | 'payee' | 'date'>): Promise<string | null> {
    const [row] = await this.db
      .select({ categoryId: schema.transactions.categoryId })
      .from(schema.transactions)
      .where(
        and(
          sql`${schema.transactions.categoryId} is not null and ${schema.transactions.categoryId} not in (${SPLIT_CATEGORY_ID}, ${TRANSFER_CATEGORY_ID})`,
          sql`lower(${schema.transactions.payee}) = ${transaction.payee.toLowerCase()}`,
          sql`${schema.transactions.id} <> ${transaction.id}`,
          sql`${schema.transactions.date} <= ${transaction.date}`,
        ),
      )
      .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt))
      .limit(1);
    return row?.categoryId ?? null;
  }

  /**
   * What's in a bank's export of the account and not in the app: those you
   * deleted from the app, moves to and from pots (which the app keeps as
   * accounts of their own), and the rest, still pending or not.
   */
  async missingFromStatement(accountId: string, rows: readonly StatementRow[]) {
    const where = (table: typeof schema.transactions | typeof schema.deletedImports | typeof schema.pendingTransactions) =>
      this.db.select({ importId: table.importId }).from(table).where(eq(table.accountId, accountId));
    const [kept, deleted, pending] = (await Promise.all(
      [schema.transactions, schema.deletedImports, schema.pendingTransactions].map(
        async (table) => new Set((await where(table)).map((row) => row.importId)),
      ),
    )) as [Set<string | null>, Set<string | null>, Set<string | null>];
    const unknown = rows.filter((row) => row.amount !== 0 && !kept.has(row.importId) && !pending.has(row.importId));
    return {
      missing: unknown.filter((row) => !row.potTransfer && !deleted.has(row.importId)),
      deleted: unknown.filter((row) => deleted.has(row.importId)).length,
      potMoves: unknown.filter((row) => row.potTransfer && !deleted.has(row.importId)),
    };
  }

  /**
   * Inserts bank transactions, skipping any already imported. Returns how many were new.
   */
  async importTransactions(accountId: string, imported: readonly ImportedTransaction[]): Promise<number> {
    return (await this.importNew(accountId, imported)).length;
  }

  /**
   * Inserts bank transactions, skipping any already imported, and returns the
   * import ids of the new ones. Rows go in batches: a year of history in one
   * statement overflows Drizzle's query builder. With `spending`, none of them
   * can be the other side of a transfer, however alike.
   */
  async importNew(accountId: string, imported: readonly ImportedTransaction[], { spending = false } = {}): Promise<string[]> {
    const deleted = new Set(
      (
        await this.db
          .select({ importId: schema.deletedImports.importId })
          .from(schema.deletedImports)
          .where(eq(schema.deletedImports.accountId, accountId))
      ).map((row) => row.importId),
    );
    const wanted = imported.filter((transaction) => !deleted.has(transaction.importId));
    await this.settleByBank(accountId, wanted);
    const fresh = await this.claimTypedIn(accountId, spending ? wanted : await this.claimTransferSides(accountId, wanted));
    const added: string[] = [];
    const transfers = fresh.filter((transaction) => transaction.transferAccountId);
    const others = fresh.filter((transaction) => !transaction.transferAccountId);
    // Both sides of a transfer are saved together: with only one, the money looks spent, and is missing from Ready to Assign.
    for (const transfer of transfers) {
      await this.atOnce(async (store) => {
        for (const row of await store.insertFromBank(accountId, [transfer])) {
          added.push(row.importId);
          await store.makeTransfer(row.id, transfer.transferAccountId as string);
        }
      });
    }
    for (let start = 0; start < others.length; start += IMPORT_BATCH) {
      const inserted = await this.insertFromBank(accountId, others.slice(start, start + IMPORT_BATCH));
      added.push(...inserted.map((row) => row.importId));
      const byImportId = new Map(others.map((transaction) => [transaction.importId, transaction]));
      await this.splitAsPlanned(
        inserted.flatMap((row) => {
          const transaction = byImportId.get(row.importId) as ImportedTransaction;
          const { recurringId, categoryByHand } = transaction;
          return recurringId && !categoryByHand ? [{ ...transaction, id: row.id, recurringId }] : [];
        }),
      );
    }
    return added;
  }

  /** Inserts bank transactions as they are, leaving out any already there, and returns the new ones. */
  private async insertFromBank(
    accountId: string,
    transactions: readonly ImportedTransaction[],
  ): Promise<{ id: string; importId: string }[]> {
    const inserted = await this.db
      .insert(schema.transactions)
      .values(
        transactions.map(({ transferAccountId: _, ...transaction }) => ({
          id: id(),
          accountId,
          source: 'bank' as const,
          ...transaction,
          categoryId: transaction.categoryId ?? null,
          recurringId: transaction.recurringId ?? null,
        })),
      )
      .onConflictDoNothing({ target: [schema.transactions.accountId, schema.transactions.importId] })
      .returning({ id: schema.transactions.id, importId: schema.transactions.importId });
    return inserted as { id: string; importId: string }[];
  }

  /**
   * Splits new transactions that are payments you planned to split. Kept as
   * if you'd split them yourself, so rules leave them alone. Only the first
   * to pay each one is split.
   */
  private async splitAsPlanned(arrived: readonly { id: string; recurringId: string; date: string; amount: number }[]): Promise<void> {
    if (arrived.length === 0) return;
    const changes = await this.db
      .select({ change: schema.paymentChanges, frequency: schema.recurringTransactions.frequency })
      .from(schema.paymentChanges)
      .innerJoin(schema.recurringTransactions, eq(schema.paymentChanges.recurringId, schema.recurringTransactions.id))
      .where(
        and(
          inArray(
            schema.paymentChanges.recurringId,
            arrived.map((transaction) => transaction.recurringId),
          ),
          sql`${schema.paymentChanges.splits} <> '[]'::jsonb`,
        ),
      );
    for (const { change, frequency } of changes) {
      const pays = (transaction: { date: string }) => isPaid({ frequency }, change.date, [transaction.date]);
      const payment = arrived.find((transaction) => transaction.recurringId === change.recurringId && pays(transaction));
      const splits = payment && fitSplits(change.splits, payment.amount);
      if (!splits) continue;
      const others = await this.db
        .select({ date: schema.transactions.date })
        .from(schema.transactions)
        .where(
          and(
            ON_BOOKS,
            eq(schema.transactions.recurringId, change.recurringId),
            notInArray(
              schema.transactions.id,
              arrived.map((transaction) => transaction.id),
            ),
          ),
        );
      if (!others.some(pays)) await this.splitTransaction(payment.id, splits.map(wholePart));
    }
  }

  /**
   * Settles a pending payment now, rather than waiting for the bank: it goes
   * in the ledger as the bank's would, with the category it has, or becomes
   * the one typed in that it was paired with. When the bank settles it, the
   * bank's date and amount replace its own.
   */
  async settlePending(accountId: string, importId: string): Promise<Transaction> {
    const payment = (await this.listPending(accountId)).find((candidate) => candidate.importId === importId);
    if (!payment) throw new NotFoundError('Pending payment', importId);
    const { date, amount, memo, recurringId } = payment;
    const typed = payment.typedId !== undefined;
    await this.importNew(accountId, [
      {
        importId,
        date,
        amount,
        payee: originalPayee(payment),
        memo,
        recurringId,
        // One typed in keeps its own payee and category.
        ...(typed ? {} : { categoryId: payment.categoryId, transferAccountId: payment.transferAccountId, categoryByHand: payment.chosen }),
      },
    ]);
    await this.removePending(accountId, importId);
    const where = and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.importId, importId));
    const [row] = await this.db
      .update(schema.transactions)
      .set({ settledByHand: true })
      .where(where)
      .returning({ id: schema.transactions.id });
    return this.getTransaction((row as { id: string }).id);
  }

  /** Ones you settled yourself take the date and amount the bank settled them with. */
  private async settleByBank(accountId: string, imported: readonly ImportedTransaction[]): Promise<void> {
    if (imported.length === 0) return;
    const byHand = await this.db
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          eq(schema.transactions.settledByHand, true),
          inArray(
            schema.transactions.importId,
            imported.map((transaction) => transaction.importId),
          ),
        ),
      );
    for (const row of byHand) {
      const bank = imported.find((transaction) => transaction.importId === row.importId) as ImportedTransaction;
      // A split's parts add up to what it was; changing it is left to you.
      const amount = row.categoryId === SPLIT_CATEGORY_ID ? row.amount : bank.amount;
      await this.db
        .update(schema.transactions)
        .set({ date: bank.date, amount, settledByHand: false })
        .where(eq(schema.transactions.id, row.id));
      if (row.transferId !== null) {
        // The other side this app made follows it.
        await this.db
          .update(schema.transactions)
          .set({ date: bank.date, amount: -amount })
          .where(and(eq(schema.transactions.id, row.transferId), eq(schema.transactions.madeForTransfer, true)));
      }
    }
  }

  /**
   * When the bank sends a transaction that is the other side of a transfer
   * this app already made up (cash taken out, say, before the cash account's
   * bank caught up), the made-up side becomes the bank's. Returns the rest.
   */
  protected async claimTransferSides(accountId: string, imported: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    const waiting = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.madeForTransfer, true)));
    if (waiting.length === 0) return [...imported];
    const known = new Set(
      (
        await this.db
          .select({ importId: schema.transactions.importId })
          .from(schema.transactions)
          .where(
            and(
              eq(schema.transactions.accountId, accountId),
              inArray(
                schema.transactions.importId,
                imported.map((t) => t.importId),
              ),
            ),
          )
      ).map((row) => row.importId),
    );
    const rest: ImportedTransaction[] = [];
    for (const transaction of imported) {
      const side = known.has(transaction.importId)
        ? undefined
        : waiting
            .filter(
              (candidate) => candidate.amount === transaction.amount && daysApart(candidate.date, transaction.date) <= TRANSFER_MATCH_DAYS,
            )
            .sort((a, b) => daysApart(a.date, transaction.date) - daysApart(b.date, transaction.date))[0];
      if (!side) {
        rest.push(transaction);
        continue;
      }
      waiting.splice(waiting.indexOf(side), 1);
      await this.db
        .update(schema.transactions)
        .set({ source: 'bank', madeForTransfer: false, importId: transaction.importId, date: transaction.date, payee: transaction.payee })
        .where(eq(schema.transactions.id, side.id));
    }
    return rest;
  }

  /** Saves new categories, recurring links, payees and memos worked out by the rules. A payee or memo left out stays. */
  async saveLinks(links: readonly TransactionLinks[]): Promise<void> {
    for (const { id: transactionId, categoryId, recurringId, transferAccountId, payee, memo } of links) {
      const [row] = (await this.db
        .update(schema.transactions)
        .set({
          // One before it may have made this the other side of a transfer, which it stays.
          categoryId: sql`case when ${schema.transactions.transferId} is null then ${categoryId} else ${schema.transactions.categoryId} end`,
          recurringId,
          payee,
          memo,
        })
        .where(eq(schema.transactions.id, transactionId))
        .returning({ transferId: schema.transactions.transferId })) as [{ transferId: string | null }];
      if (transferAccountId && row.transferId === null) await this.makeTransfer(transactionId, transferAccountId);
    }
  }

  /** Fills in what rules chose for pending payments, leaving the ones you chose yourself. */
  async savePendingLinks(links: readonly (PendingKey & Omit<TransactionLinks, 'id'>)[]): Promise<void> {
    for (const { accountId, importId, categoryId, recurringId, transferAccountId } of links) {
      await this.db
        .update(schema.pendingTransactions)
        .set({ categoryId, recurringId, transferAccountId })
        .where(
          and(
            eq(schema.pendingTransactions.accountId, accountId),
            eq(schema.pendingTransactions.importId, importId),
            eq(schema.pendingTransactions.chosen, false),
          ),
        );
    }
  }

  /** Changes an account's starting balance by an amount, so its balance matches the bank's. */
  async adjustStartingBalance(accountId: string, by: number, today: string): Promise<void> {
    const where = and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.importId, STARTING_BALANCE_ID));
    const [existing] = await this.db.select().from(schema.transactions).where(where);
    if (existing) {
      await this.db
        .update(schema.transactions)
        .set({ amount: existing.amount + by })
        .where(where);
      return;
    }
    const [earliest] = await this.db
      .select({ date: schema.transactions.date })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), ON_BOOKS))
      .orderBy(asc(schema.transactions.date))
      .limit(1);
    await this.importTransactions(accountId, [
      {
        importId: STARTING_BALANCE_ID,
        date: earliest?.date ?? today,
        amount: by,
        payee: 'Starting balance',
        memo: '',
        categoryId: INCOME_CATEGORY_ID,
      },
    ]);
  }
}
