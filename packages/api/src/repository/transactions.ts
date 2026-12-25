import {
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  TRANSFER_NEEDS_ACCOUNT,
  TRANSFER_PAYEE,
  TRANSFER_PAYEE_FIXED,
  type Split,
  INCOME_CATEGORY_ID,
  type CreateTransactionInput,
  type IsoDate,
  monthOf,
  monthRange,
  type PayeeReport,
  type ReportActivity,
  type ReportKind,
  type SpendingReport,
  type Transaction,
  type UpdateTransactionInput,
  type BulkEditInput,
  type BulkResult,
} from '@budget/core';
import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  not,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import {
  type TransactionRow,
  type TransactionFilter,
  type TagCount,
  type TransactionPage,
  STARTING_BALANCE_ID,
  id,
  toTransaction,
  ON_BOOKS,
  NEWEST_FIRST,
  encodeCursor,
  decodeCursor,
  SORT_COLUMNS,
  type TransactionOrder,
} from './shared.ts';
import { PendingStore } from './pending.ts';

/** One still waiting for the bank's isn't on the books yet, so its money can't have arrived anywhere else either. */
function requireOnBooks(transaction: TransactionRow): void {
  if (transaction.awaitingBank) throw new BadRequestError('A transaction waiting for the bank’s can’t be a transfer yet');
}

/** What isn't spending: money coming in, moving between accounts, and a split as a whole. */
const NOT_SPENDING = [INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, SPLIT_CATEGORY_ID];

/**
 * An account's opening balance goes to Ready to Assign as income does, but
 * it's money there already, which nobody was paid.
 */
const STARTING_BALANCE = or(
  sql`${schema.transactions.importId} is not distinct from ${STARTING_BALANCE_ID}`,
  and(eq(schema.transactions.source, 'manual'), eq(schema.transactions.payee, 'Starting balance')),
) as SQL;

/** What counts in each half of the spending report: whole transactions, the parts of split ones, and which way is up. */
const COUNTED: Record<ReportKind, { whole: SQL | undefined; part: SQL; sign: 1 | -1 }> = {
  spending: {
    whole: or(
      and(isNotNull(schema.transactions.categoryId), notInArray(schema.transactions.categoryId, NOT_SPENDING)),
      and(isNull(schema.transactions.categoryId), lt(schema.transactions.amount, 0)),
    ),
    part: notInArray(schema.transactionSplits.categoryId, NOT_SPENDING),
    sign: -1,
  },
  income: {
    whole: and(
      or(
        eq(schema.transactions.categoryId, INCOME_CATEGORY_ID),
        and(isNull(schema.transactions.categoryId), gt(schema.transactions.amount, 0)),
      ),
      not(STARTING_BALANCE),
    ),
    part: eq(schema.transactionSplits.categoryId, INCOME_CATEGORY_ID),
    sign: 1,
  },
};

/** A split part's own payee, or the whole transaction's. */
const PART_PAYEE = sql<string>`coalesce(nullif(${schema.transactionSplits.payee}, ''), ${schema.transactions.payee})`;

/** Sums amounts into a row of months for each key: money out counts up, or money in does. */
function byMonth<R extends { month: string; amount: string }, K>(
  months: string[],
  rows: R[],
  keyOf: (row: R) => K,
  sign: 1 | -1 = COUNTED.spending.sign,
) {
  const sums = new Map<K, number[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const amounts = sums.get(key) ?? months.map(() => 0);
    const at = months.indexOf(row.month);
    amounts[at] = (amounts[at] as number) + sign * Number(row.amount);
    sums.set(key, amounts);
  }
  return [...sums].map(([key, amounts]) => ({ key, amounts, total: amounts.reduce((total, amount) => total + amount, 0) }));
}

/** Transactions: listing, searching, reporting on and changing them. */
export class TransactionStore extends PendingStore {
  protected transactionConditions(filter: TransactionFilter): SQL[] {
    const conditions: SQL[] = [ON_BOOKS];
    if (filter.accountId) conditions.push(eq(schema.transactions.accountId, filter.accountId));
    if (filter.uncategorised) conditions.push(isNull(schema.transactions.categoryId));
    if (filter.tag) conditions.push(arrayContains(schema.transactions.tags, [filter.tag]));
    if (filter.potId) conditions.push(eq(schema.transactions.potId, filter.potId));
    // One parameter however many there are; ids never have commas.
    if (filter.ids) conditions.push(sql`${schema.transactions.id} = any(string_to_array(${filter.ids.join(',')}, ','))`);
    return conditions;
  }

  /** Every tag in use, alphabetically, with how many transactions have it. */
  async listTags(): Promise<TagCount[]> {
    const tag = sql<string>`unnest(${schema.transactions.tags})`.as('tag');
    const tagged = this.db.select({ tag }).from(schema.transactions).as('tagged');
    const rows = await this.db
      .select({ tag: tagged.tag, count: sql<number>`count(*)::int` })
      .from(tagged)
      .groupBy(tagged.tag)
      .orderBy(asc(tagged.tag));
    return rows;
  }

  /** Every transaction a search could look at, with its splits. */
  async searchable(filter: TransactionFilter): Promise<Transaction[]> {
    return this.withSplits(await this.listTransactions(filter));
  }

  async listTransactions(filter: TransactionFilter = {}): Promise<Transaction[]> {
    const conditions = this.transactionConditions(filter);
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(...conditions))
      .orderBy(...NEWEST_FIRST);
    return rows.map(toTransaction);
  }

  /**
   * The transactions a scan for repeating payments looks at: from `from` to
   * `to`, not already part of a schedule, a transfer or a split, and with a
   * payee and an amount. Picked out here rather than after reading every
   * transaction, as the home page runs this scan each time it shows.
   */
  async scheduleCandidates(from: IsoDate, to: IsoDate): Promise<Transaction[]> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(
        and(
          ON_BOOKS,
          gte(schema.transactions.date, from),
          lte(schema.transactions.date, to),
          isNull(schema.transactions.recurringId),
          isNull(schema.transactions.transferAccountId),
          sql`${schema.transactions.categoryId} is distinct from ${TRANSFER_CATEGORY_ID}`,
          sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`,
          sql`${schema.transactions.amount} <> 0`,
          sql`${schema.transactions.payee} <> ''`,
        ),
      )
      .orderBy(...NEWEST_FIRST);
    return rows.map(toTransaction);
  }

  /**
   * One page of transactions, newest first unless another order is given.
   * Each has the balance of its account once it is counted.
   */
  async pageTransactions(
    filter: TransactionFilter,
    limit: number,
    cursor?: string,
    { sort = 'date', order = 'desc' }: TransactionOrder = {},
  ): Promise<TransactionPage> {
    const conditions = this.transactionConditions(filter);
    // Newest first, a page carries on from the last row; any other way, from a count of rows.
    const keyed = sort === 'date' && order === 'desc';
    const position = cursor ? decodeCursor(cursor, keyed) : null;
    if (position?.length === 3) {
      const [date, createdAt, rowId] = position;
      conditions.push(
        sql`(${schema.transactions.date}, ${schema.transactions.createdAt}, ${schema.transactions.id}) < (${date}, ${createdAt}::timestamptz, ${rowId})`,
      );
    }
    const direction = order === 'asc' ? asc : desc;
    const ordering =
      sort === 'date'
        ? [direction(schema.transactions.date), direction(schema.transactions.createdAt), direction(schema.transactions.id)]
        : [sql`${direction(SORT_COLUMNS[sort])} nulls last`, ...NEWEST_FIRST];
    const offset = position?.length === 1 ? position[0] : 0;
    const rows = await this.db
      .select(getTableColumns(schema.transactions))
      .from(schema.transactions)
      .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
      .leftJoin(schema.categories, eq(schema.transactions.categoryId, schema.categories.id))
      .where(and(...conditions))
      .orderBy(...ordering)
      .limit(limit + 1)
      .offset(offset);
    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    let nextCursor: string | null = null;
    if (rows.length > limit && last) {
      nextCursor = encodeCursor(keyed ? [last.date, last.createdAt, last.id] : [offset + limit]);
    }
    const balances = await this.runningBalances(items.map((row) => row.id));
    return {
      items: (await this.withSplits(items.map(toTransaction))).map((transaction) => ({
        ...transaction,
        balance: balances.get(transaction.id) as number,
      })),
      nextCursor,
    };
  }

  /** Each transaction's account balance once it, and everything in that account before it, is counted. */
  protected async runningBalances(transactionIds: string[]): Promise<Map<string, number>> {
    if (transactionIds.length === 0) return new Map();
    const before = sql`(select coalesce(sum(earlier.amount), 0) from ${schema.transactions} earlier
      where earlier.account_id = ${schema.transactions.accountId} and not earlier.awaiting_bank
      and (earlier.date, earlier.created_at, earlier.id) <= (${schema.transactions.date}, ${schema.transactions.createdAt}, ${schema.transactions.id}))`;
    const rows = await this.db
      .select({ id: schema.transactions.id, balance: sql<string>`${before}` })
      .from(schema.transactions)
      .where(inArray(schema.transactions.id, transactionIds));
    return new Map(rows.map((row) => [row.id, Number(row.balance)]));
  }

  /**
   * What went out of each category between two days, a column a month, and
   * what came in, in accounts on the budget. Transfers are neither. Without a
   * category, money going out counts as spending and money coming in as income.
   */
  async spendingReport(from: IsoDate, to: IsoDate): Promise<SpendingReport> {
    const { months, month, inRange } = this.reportRange(from, to);
    const read = async (kind: ReportKind) => {
      const [whole, parts] = await Promise.all([
        this.db
          .select({ month, categoryId: schema.transactions.categoryId, amount: sql<string>`sum(${schema.transactions.amount})` })
          .from(schema.transactions)
          .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
          .where(and(inRange, COUNTED[kind].whole))
          .groupBy(month, schema.transactions.categoryId),
        this.db
          .select({ month, categoryId: schema.transactionSplits.categoryId, amount: sql<string>`sum(${schema.transactionSplits.amount})` })
          .from(schema.transactionSplits)
          .innerJoin(schema.transactions, eq(schema.transactionSplits.transactionId, schema.transactions.id))
          .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
          .where(and(inRange, COUNTED[kind].part))
          .groupBy(month, schema.transactionSplits.categoryId),
      ]);
      return byMonth(months, [...whole, ...parts], (row) => row.categoryId, COUNTED[kind].sign).map(({ key, amounts, total }) => ({
        categoryId: key,
        amounts,
        total,
      }));
    };
    const [rows, income] = await Promise.all([read('spending'), read('income')]);
    return { months, rows, income };
  }

  /**
   * The transactions, and parts of split ones, that the spending report adds
   * up for some of its categories between two days, newest first.
   */
  async reportActivity({
    from,
    to,
    kind,
    categories,
  }: {
    from: IsoDate;
    to: IsoDate;
    kind: ReportKind;
    categories: (string | null)[];
  }): Promise<ReportActivity[]> {
    const { inRange } = this.reportRange(from, to);
    const { whole, part, sign } = COUNTED[kind];
    const ids = categories.filter((categoryId) => categoryId !== null);
    const shared = { transactionId: schema.transactions.id, date: schema.transactions.date, memo: schema.transactions.memo };
    const [transactions, parts] = await Promise.all([
      this.db
        .select({
          ...shared,
          id: schema.transactions.id,
          payee: schema.transactions.payee,
          categoryId: schema.transactions.categoryId,
          amount: schema.transactions.amount,
        })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(
          and(
            inRange,
            whole,
            or(
              inArray(schema.transactions.categoryId, ids),
              categories.includes(null) ? isNull(schema.transactions.categoryId) : undefined,
            ),
          ),
        ),
      this.db
        .select({
          ...shared,
          id: schema.transactionSplits.id,
          payee: PART_PAYEE,
          categoryId: schema.transactionSplits.categoryId,
          amount: schema.transactionSplits.amount,
        })
        .from(schema.transactionSplits)
        .innerJoin(schema.transactions, eq(schema.transactionSplits.transactionId, schema.transactions.id))
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(inRange, part, inArray(schema.transactionSplits.categoryId, ids))),
    ]);
    return [...transactions, ...parts]
      .map((row) => ({ ...row, amount: row.amount * sign }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount || a.id.localeCompare(b.id));
  }

  /**
   * What went to each payee between two days, a column a month, the most
   * first. Counted as the spending report counts it; a split's parts go to
   * their own payees, if they have them.
   */
  async payeeReport(from: IsoDate, to: IsoDate): Promise<PayeeReport> {
    const { months, month, inRange } = this.reportRange(from, to);
    const amount = sql<string>`sum(${schema.transactions.amount})`;
    const count = sql<number>`count(*)::int`;
    const [whole, parts] = await Promise.all([
      this.db
        .select({ month, payee: schema.transactions.payee, amount, count })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(inRange, COUNTED.spending.whole))
        .groupBy(month, schema.transactions.payee),
      this.db
        .select({ month, payee: PART_PAYEE, amount: sql<string>`sum(${schema.transactionSplits.amount})`, count })
        .from(schema.transactionSplits)
        .innerJoin(schema.transactions, eq(schema.transactionSplits.transactionId, schema.transactions.id))
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(inRange, COUNTED.spending.part))
        .groupBy(month, PART_PAYEE),
    ]);
    const rows = [...whole, ...parts];
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.payee, (counts.get(row.payee) ?? 0) + row.count);
    return {
      months,
      rows: byMonth(months, rows, (row) => row.payee)
        .map(({ key, amounts, total }) => ({ payee: key, amounts, total, count: counts.get(key) as number }))
        .sort((a, b) => b.total - a.total || a.payee.localeCompare(b.payee)),
    };
  }

  /** A report's months, and what picks out the spending between its days. */
  private reportRange(from: IsoDate, to: IsoDate) {
    return {
      months: monthRange(monthOf(from), monthOf(to)),
      month: sql<string>`substr(${schema.transactions.date}, 1, 7)`,
      inRange: and(eq(schema.accounts.onBudget, true), ON_BOOKS, gte(schema.transactions.date, from), lte(schema.transactions.date, to)),
    };
  }

  async getTransaction(transactionId: string): Promise<Transaction> {
    return (await this.withSplits([toTransaction(await this.transactionRow(transactionId))]))[0] as Transaction;
  }

  async createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    const { transferAccountId, ...fields } = input;
    await this.getAccount(fields.accountId);
    await this.requireCategory(fields.categoryId, true);
    // Checked before anything is saved, so a transfer that can't be made leaves nothing behind.
    if (transferAccountId) await this.requireTransferAccount(fields.accountId, transferAccountId);
    const [row] = (await this.db
      .insert(schema.transactions)
      .values({
        id: id(),
        ...fields,
        categoryByHand: Boolean(fields.categoryId ?? transferAccountId),
        memoByHand: fields.memo !== '',
        source: 'manual',
      })
      .returning()) as [TransactionRow];
    if (!transferAccountId) return toTransaction(row);
    await this.makeTransfer(row.id, transferAccountId);
    return this.getTransaction(row.id);
  }

  /**
   * Makes a transaction a transfer to or from another account. The money's
   * other side is a transaction there: one already imported from the bank if
   * there is one for the opposite amount within a few days, otherwise a new one.
   */
  async makeTransfer(transactionId: string, toAccountId: string): Promise<void> {
    const row = await this.transactionRow(transactionId);
    const categoryId = await this.transferCategory(toAccountId);
    if (row.transferId !== null && row.transferAccountId === toAccountId) {
      await this.db.update(schema.transactions).set({ categoryId }).where(eq(schema.transactions.id, transactionId));
      return;
    }
    await this.requireTransferAccount(row.accountId, toAccountId);
    await this.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) await this.breakSplitTransfers(transactionId);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    const otherId = await this.otherSide(row, row.amount, row.payee, toAccountId);
    await this.db
      .update(schema.transactions)
      .set({ categoryId, transferAccountId: toAccountId, transferId: otherId })
      .where(eq(schema.transactions.id, transactionId));
  }

  /** Whether a transaction moves money in or out of a pot whose money counts as spent, so it has a category as well as another side. */
  private async spentInPot({ transferAccountId }: TransactionRow): Promise<boolean> {
    return transferAccountId !== null && (await this.transferCategory(transferAccountId)) !== TRANSFER_CATEGORY_ID;
  }

  /**
   * Splits a transaction across categories. The parts must add up to its
   * amount. A part can be a transfer to another account, which then gets the
   * money's other side. An empty list undoes a split, leaving it uncategorised.
   */
  async splitTransaction(transactionId: string, splits: readonly Split[]): Promise<Transaction> {
    const existing = await this.transactionRow(transactionId);
    if (await this.spentInPot(existing)) throw new BadRequestError('Money moved to or from a pot can’t be split');
    if (splits.length > 0 && splits.reduce((total, split) => total + split.amount, 0) !== existing.amount) {
      throw new BadRequestError('The parts of a split must add up to the transaction’s amount');
    }
    for (const split of splits) {
      await this.requireCategory(split.categoryId, true);
      if (split.categoryId === TRANSFER_CATEGORY_ID) {
        requireOnBooks(existing);
        await this.requireTransferAccount(existing.accountId, split.transferAccountId as string);
      }
    }
    await this.breakTransfer(existing);
    await this.breakSplitTransfers(transactionId);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    for (const [index, split] of splits.entries()) {
      const transferAccountId = split.categoryId === TRANSFER_CATEGORY_ID ? split.transferAccountId : null;
      const transferId = transferAccountId
        ? await this.otherSide(existing, split.amount, split.payee || existing.payee, transferAccountId)
        : null;
      await this.db
        .insert(schema.transactionSplits)
        .values({ id: id(), transactionId, ...split, transferAccountId, transferId, sortOrder: index });
    }
    const [row] = (await this.db
      .update(schema.transactions)
      .set({ categoryId: splits.length > 0 ? SPLIT_CATEGORY_ID : null, categoryByHand: splits.length > 0 })
      .where(eq(schema.transactions.id, transactionId))
      .returning()) as [TransactionRow];
    return (await this.withSplits([toTransaction(row)]))[0] as Transaction;
  }

  async updateTransaction(transactionId: string, changes: UpdateTransactionInput): Promise<Transaction> {
    const { transferAccountId, ...fields } = changes;
    await this.requireCategory(fields.categoryId, true);
    const current = await this.transactionRow(transactionId);
    if (fields.categoryId === TRANSFER_CATEGORY_ID && !transferAccountId && current.transferAccountId === null) {
      throw new BadRequestError(TRANSFER_NEEDS_ACCOUNT);
    }
    // Checked before anything changes, so a transfer that can't be made leaves the transaction as it was.
    if (transferAccountId) {
      requireOnBooks(current);
      await this.requireTransferAccount(current.accountId, transferAccountId);
    }
    if (fields.amount !== undefined && fields.categoryId === undefined && transferAccountId === undefined) {
      if (current.categoryId === SPLIT_CATEGORY_ID && current.amount !== fields.amount) {
        throw new BadRequestError('Undo the split before changing the amount, so the parts still add up.');
      }
    }
    const categoryId = transferAccountId ? TRANSFER_CATEGORY_ID : fields.categoryId === undefined ? current.categoryId : fields.categoryId;
    if (categoryId === TRANSFER_CATEGORY_ID && fields.payee !== undefined) {
      // Sent back as it was, it isn't being changed.
      if (fields.payee !== TRANSFER_PAYEE && fields.payee !== current.payee) throw new BadRequestError(TRANSFER_PAYEE_FIXED);
      delete fields.payee;
    }
    // A category you choose stays, whatever rules and schedules say; choosing none hands it back to them.
    const recategorised = fields.categoryId !== undefined || transferAccountId !== undefined;
    // A memo you type stays too; the edit form sends it even when it's unchanged. Clearing it hands it back.
    const retyped = fields.memo !== undefined && fields.memo !== current.memo;
    const saved = {
      ...fields,
      ...(recategorised ? { categoryByHand: fields.categoryId !== null } : {}),
      ...(retyped ? { memoByHand: fields.memo !== '' } : {}),
    };
    // Giving a split transaction one category undoes the split.
    if (recategorised) {
      await this.breakSplitTransfers(transactionId);
      await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    } else if (current.categoryId === SPLIT_CATEGORY_ID && fields.date !== undefined) {
      // The other sides this app made for the split's transfer parts follow its date.
      await this.db
        .update(schema.transactions)
        .set({ date: fields.date })
        .where(and(eq(schema.transactions.transferId, transactionId), eq(schema.transactions.madeForTransfer, true)));
    }
    // One spent by going into a pot is still a move to it, whatever its category.
    const stopsTransfer =
      (transferAccountId === null || (fields.categoryId !== undefined && fields.categoryId !== TRANSFER_CATEGORY_ID)) &&
      !(await this.spentInPot(current));
    if (stopsTransfer) await this.breakTransfer(current);
    if (Object.keys(saved).length > 0) {
      await this.db.update(schema.transactions).set(saved).where(eq(schema.transactions.id, transactionId));
    }
    if (transferAccountId) {
      await this.makeTransfer(transactionId, transferAccountId);
    } else if (!stopsTransfer && current.transferId !== null && (fields.amount !== undefined || fields.date !== undefined)) {
      // The other side follows, unless it's the bank's, or a split with a part that moves money here.
      await this.db
        .update(schema.transactions)
        .set({ amount: -(fields.amount ?? current.amount), date: fields.date ?? current.date })
        .where(
          and(
            eq(schema.transactions.id, current.transferId),
            eq(schema.transactions.source, 'manual'),
            sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`,
          ),
        );
    }
    return this.getTransaction(transactionId);
  }

  /**
   * Makes the same changes to many transactions, one at a time as each would
   * be edited by itself. One that can't take them, such as a transfer to its
   * own account, or one already gone with the other side of a transfer, is skipped.
   */
  async bulkEdit({ ids, addTags, removeTags, ...changes }: BulkEditInput): Promise<BulkResult> {
    // A category that isn't there is wrong for all of them.
    await this.requireCategory(changes.categoryId, true);
    return this.eachOf(ids, async (transactionId) => {
      const tags =
        addTags || removeTags
          ? (await this.transactionRow(transactionId)).tags.filter((tag) => !removeTags?.includes(tag)).concat(addTags ?? [])
          : undefined;
      await this.updateTransaction(transactionId, { ...changes, ...(tags ? { tags: [...new Set(tags)] } : {}) });
    });
  }

  /** Deletes many transactions, as each would be deleted by itself. */
  async bulkDelete(ids: string[]): Promise<BulkResult> {
    return this.eachOf(ids, (transactionId) => this.deleteTransaction(transactionId));
  }

  private async eachOf(ids: string[], change: (id: string) => Promise<void>): Promise<BulkResult> {
    const result: BulkResult = { changed: 0, skipped: [] };
    for (const transactionId of new Set(ids)) {
      try {
        await change(transactionId);
        result.changed++;
      } catch (error) {
        if (!(error instanceof BadRequestError || error instanceof NotFoundError)) throw error;
        result.skipped.push({ id: transactionId, reason: error.message });
      }
    }
    return result;
  }

  /** Deletes a transaction. One from the bank is remembered, so syncing doesn't bring it back. */
  async deleteTransaction(transactionId: string): Promise<void> {
    const row = await this.transactionRow(transactionId);
    await this.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) await this.breakSplitTransfers(transactionId);
    // The starting balance is the app's own, made again whenever it's needed.
    if (row.importId !== null && row.importId !== STARTING_BALANCE_ID) {
      await this.db.insert(schema.deletedImports).values({ accountId: row.accountId, importId: row.importId }).onConflictDoNothing();
    }
    await this.db.delete(schema.transactions).where(eq(schema.transactions.id, transactionId));
  }

  /** An account's transactions from a date on, with the bank's ids, to compare with what the bank lists. */
  async ledgerSince(accountId: string, date: string): Promise<{ importId: string | null; date: string; amount: number; payee: string }[]> {
    return this.db
      .select({
        importId: schema.transactions.importId,
        date: schema.transactions.date,
        amount: schema.transactions.amount,
        payee: schema.transactions.payee,
      })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), gte(schema.transactions.date, date)));
  }

  /** Removes bank transactions with a payee, returning how many went. */
  async deleteImportedByPayee(accountId: string, payee: string): Promise<number> {
    const deleted = await this.db
      .delete(schema.transactions)
      .where(
        and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.source, 'bank'), eq(schema.transactions.payee, payee)),
      )
      .returning({ id: schema.transactions.id });
    return deleted.length;
  }
}
