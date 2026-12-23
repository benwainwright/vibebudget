import {
  RESERVED_CATEGORY_IDS,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  canPairByItself,
  originalPayee,
  pairDistance,
  withShownPayee,
  type Account,
  type PendingTransaction,
} from '@budget/core';
import { and, asc, desc, eq, inArray, isNotNull, isNull, notInArray, or } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { type TransactionRow, type ImportedTransaction, type PendingKey, pendingKey } from './shared.ts';
import { AccountStore } from './accounts.ts';

/** Whether a category is one of yours, rather than none, income, a transfer or a split. */
const isSpending = (categoryId: string | null): categoryId is string =>
  categoryId !== null && !(RESERVED_CATEGORY_IDS as readonly string[]).includes(categoryId);

/** Card payments the bank hasn’t settled yet. */
/** A category you chose for a pending payment, which it keeps when it settles. */
type PendingChoice = { categoryId: string; transferAccountId: string | null; categoryByHand: true };

export class PendingStore extends AccountStore {
  /**
   * Pending payments, newest first, in one account or all of them. One paired
   * with a transaction typed in shows its payee and category, and a transfer
   * the payee they all have.
   */
  async listPending(accountId?: string): Promise<PendingTransaction[]> {
    const [rows, taken] = await Promise.all([
      this.db
        .select()
        .from(schema.pendingTransactions)
        .where(accountId ? eq(schema.pendingTransactions.accountId, accountId) : undefined)
        .orderBy(desc(schema.pendingTransactions.date), asc(schema.pendingTransactions.importId)),
      this.pendingTaken(),
    ]);
    return rows.map((row) => {
      const typed = taken.get(pendingKey(row));
      return withShownPayee<PendingTransaction>(
        typed ? { ...row, payee: typed.payee, categoryId: typed.categoryId, transferAccountId: null, typedId: typed.id } : row,
      );
    });
  }

  /** Pending payments already paired with a transaction typed in, by `pendingKey`. */
  protected async pendingTaken(): Promise<Map<string, TransactionRow>> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.awaitingBank, true), isNotNull(schema.transactions.pendingImportId)));
    return new Map(rows.map((row) => [pendingKey({ accountId: row.accountId, importId: row.pendingImportId as string }), row]));
  }

  /**
   * The categories you chose for an account's pending payments, by the bank's id. They stay yours once settled.
   * A category deleted since, or a transfer whose other account went, is left out.
   */
  async pendingChoices(accountId: string): Promise<Map<string, PendingChoice>> {
    const categoryIds = new Set((await this.listCategories()).map((category) => category.id));
    const choices = new Map<string, PendingChoice>();
    for (const row of await this.listPending(accountId)) {
      const { categoryId, transferAccountId } = row;
      // Rules choose again when it settles; only your own choice is carried over.
      if (!row.chosen || categoryId === null) continue;
      const known = categoryIds.has(categoryId) || (RESERVED_CATEGORY_IDS as readonly string[]).includes(categoryId);
      if (!known || (categoryId === TRANSFER_CATEGORY_ID && !transferAccountId)) continue;
      choices.set(row.importId, { categoryId, transferAccountId, categoryByHand: true });
    }
    return choices;
  }

  /** Records a sync, and the balance the bank reported if it reported one. */
  /**
   * Replaces an account's pending payments with what the bank says is pending
   * now, categorised by rules and payee memory. One whose category you chose
   * keeps your choice.
   */
  async replacePending(accountId: string, incoming: readonly ImportedTransaction[]): Promise<void> {
    const pending = await this.notYetBooked(accountId, incoming);
    const chosen = new Map((await this.listPending(accountId)).filter((row) => row.chosen).map((row) => [row.importId, row]));
    await this.db.delete(schema.pendingTransactions).where(eq(schema.pendingTransactions.accountId, accountId));
    // One typed in and paired with a payment that went without settling waits for the bank again.
    await this.db
      .update(schema.transactions)
      .set({ pendingImportId: null })
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          isNotNull(schema.transactions.pendingImportId),
          pending.length > 0
            ? notInArray(
                schema.transactions.pendingImportId,
                pending.map((payment) => payment.importId),
              )
            : undefined,
        ),
      );
    if (pending.length === 0) return;
    await this.db
      .insert(schema.pendingTransactions)
      .values(
        pending.map((payment) => {
          const mine = chosen.get(payment.importId);
          return {
            accountId,
            importId: payment.importId,
            date: payment.date,
            amount: payment.amount,
            payee: payment.payee,
            memo: payment.memo,
            categoryId: mine ? mine.categoryId : (payment.categoryId ?? null),
            transferAccountId: mine ? mine.transferAccountId : (payment.transferAccountId ?? null),
            chosen: Boolean(mine),
            recurringId: payment.recurringId ?? null,
          };
        }),
      )
      .onConflictDoNothing();
    await this.pairPendingByItself(accountId);
  }

  /**
   * Adds or updates one pending payment the bank told the app about. One whose
   * category you chose keeps it.
   */
  async savePending(accountId: string, payment: ImportedTransaction): Promise<void> {
    if ((await this.notYetBooked(accountId, [payment])).length === 0) return;
    const where = and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, payment.importId));
    const [existing] = await this.db.select().from(schema.pendingTransactions).where(where);
    const values = {
      date: payment.date,
      amount: payment.amount,
      payee: payment.payee,
      memo: payment.memo,
      recurringId: payment.recurringId ?? null,
      ...(existing?.chosen ? {} : { categoryId: payment.categoryId ?? null, transferAccountId: payment.transferAccountId ?? null }),
    };
    await this.db
      .insert(schema.pendingTransactions)
      .values({ accountId, importId: payment.importId, chosen: false, categoryId: null, transferAccountId: null, ...values })
      .onConflictDoUpdate({ target: [schema.pendingTransactions.accountId, schema.pendingTransactions.importId], set: values });
    await this.pairPendingByItself(accountId);
  }

  /**
   * Those the ledger doesn't have yet. One you settled yourself is there
   * already, and one you deleted after that stays gone.
   */
  private async notYetBooked(accountId: string, payments: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    if (payments.length === 0) return [];
    const importIds = payments.map((payment) => payment.importId);
    const [booked, deleted] = await Promise.all([
      this.db
        .select({ importId: schema.transactions.importId })
        .from(schema.transactions)
        .where(and(eq(schema.transactions.accountId, accountId), inArray(schema.transactions.importId, importIds))),
      this.db
        .select({ importId: schema.deletedImports.importId })
        .from(schema.deletedImports)
        .where(and(eq(schema.deletedImports.accountId, accountId), inArray(schema.deletedImports.importId, importIds))),
    ]);
    const known = new Set([...booked, ...deleted].map((row) => row.importId));
    return payments.filter((payment) => !known.has(payment.importId));
  }

  /**
   * What pending payments have spent from categories in budget accounts. The
   * bank has already taken this money, though the budget doesn't count it
   * until it settles. One paired with a split typed in counts by its parts.
   */
  async pendingSpending(): Promise<(PendingKey & Pick<PendingTransaction, 'date' | 'amount'> & { categoryId: string })[]> {
    const [payments, accounts] = await Promise.all([
      this.listPending(),
      this.db.select({ id: schema.accounts.id }).from(schema.accounts).where(eq(schema.accounts.onBudget, true)),
    ]);
    const onBudget = new Set(accounts.map((account) => account.id));
    const spent = payments.filter((payment) => payment.amount < 0 && onBudget.has(payment.accountId));
    const split = spent.filter((payment) => payment.categoryId === SPLIT_CATEGORY_ID).map((payment) => payment.typedId as string);
    const parts =
      split.length === 0
        ? []
        : await this.db.select().from(schema.transactionSplits).where(inArray(schema.transactionSplits.transactionId, split));
    return spent.flatMap(({ accountId, importId, date, amount, categoryId, typedId }) =>
      (categoryId === SPLIT_CATEGORY_ID ? parts.filter((part) => part.transactionId === typedId) : [{ categoryId, amount }]).flatMap(
        (part) => (isSpending(part.categoryId) ? [{ accountId, importId, date, amount: part.amount, categoryId: part.categoryId }] : []),
      ),
    );
  }

  /** The categories a payment from the bank was spent from, whether it has settled or is still pending. */
  async spentCategories(accountId: string, importId: string): Promise<string[]> {
    const { transactions, transactionSplits } = schema;
    const [settled, pending] = await Promise.all([
      this.db
        .select({ whole: transactions.categoryId, part: transactionSplits.categoryId })
        .from(transactions)
        .leftJoin(transactionSplits, eq(transactionSplits.transactionId, transactions.id))
        .where(and(eq(transactions.accountId, accountId), eq(transactions.importId, importId))),
      this.pendingSpending(),
    ]);
    return [
      ...settled.map((row) => row.part ?? row.whole),
      ...pending.filter((row) => row.accountId === accountId && row.importId === importId).map((row) => row.categoryId),
    ].filter(isSpending);
  }

  /** Drops a pending payment once it has settled, or won't. One typed in and paired with it waits for the bank again. */
  async removePending(accountId: string, importId: string): Promise<void> {
    await this.db
      .update(schema.transactions)
      .set({ pendingImportId: null })
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          eq(schema.transactions.awaitingBank, true),
          eq(schema.transactions.pendingImportId, importId),
        ),
      );
    await this.db
      .delete(schema.pendingTransactions)
      .where(and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, importId)));
  }

  /** Chooses a category for a pending payment, for the transaction to get when it settles. */
  async categorisePending(
    accountId: string,
    importId: string,
    { categoryId, transferAccountId }: { categoryId: string | null; transferAccountId: string | null },
  ): Promise<PendingTransaction> {
    const where = and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, importId));
    const [row] = await this.db.select().from(schema.pendingTransactions).where(where);
    if (!row) throw new NotFoundError('Pending payment', importId);
    if (categoryId === SPLIT_CATEGORY_ID) throw new BadRequestError('A payment can be split once it settles');
    await this.requireCategory(categoryId, true);
    if (transferAccountId) await this.requireTransferAccount(accountId, transferAccountId);
    // Paired with one typed in, which the payment becomes when it settles: that's what changes.
    const typed = (await this.pendingTaken()).get(pendingKey({ accountId, importId }));
    if (typed) {
      if (typed.categoryId === SPLIT_CATEGORY_ID) throw new BadRequestError('Change the split on the home page’s list, once it settles');
      if (transferAccountId) throw new BadRequestError('A payment typed in can’t be a transfer');
      await this.db
        .update(schema.transactions)
        .set({ categoryId, categoryByHand: categoryId !== null })
        .where(eq(schema.transactions.id, typed.id));
      return (await this.listPending(accountId)).find((payment) => payment.importId === importId) as PendingTransaction;
    }
    const [updated] = await this.db
      .update(schema.pendingTransactions)
      .set({ categoryId, transferAccountId, chosen: true })
      .where(where)
      .returning();
    return withShownPayee(updated as PendingTransaction);
  }

  /** Pairs transactions typed in and waiting with the account's pending payments that are surely them. */
  protected async pairPendingByItself(accountId: string): Promise<void> {
    const waiting = (
      await this.db
        .select()
        .from(schema.transactions)
        .where(
          and(
            eq(schema.transactions.accountId, accountId),
            eq(schema.transactions.awaitingBank, true),
            isNull(schema.transactions.pendingImportId),
          ),
        )
    ).map((row) => ({ ...row, split: row.categoryId === SPLIT_CATEGORY_ID }));
    if (waiting.length === 0) return;
    const taken = await this.pendingTaken();
    const free = (await this.listPending(accountId))
      .filter((payment) => !taken.has(pendingKey(payment)))
      .map((payment) => ({ ...payment, payee: originalPayee(payment) }));
    for (const payment of free) {
      const [typed] = waiting
        .filter((candidate) => canPairByItself(candidate, payment))
        .sort((a, b) => pairDistance(a, payment) - pairDistance(b, payment));
      if (!typed) continue;
      waiting.splice(waiting.indexOf(typed), 1);
      await this.db.update(schema.transactions).set({ pendingImportId: payment.importId }).where(eq(schema.transactions.id, typed.id));
    }
  }

  /**
   * Stops an account syncing with its bank. It stays, with its transactions,
   * as a manual account; linking the same bank account again picks it back up.
   */
  async unlinkAccount(accountId: string): Promise<Account> {
    const [account] = await this.db
      .select({ bankLinkId: schema.accounts.bankLinkId })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    if (!account) throw new NotFoundError('Account', accountId);
    await this.db
      .update(schema.accounts)
      .set({ bankLinkId: null })
      .where(or(eq(schema.accounts.id, accountId), eq(schema.accounts.potOf, accountId)));
    // Without the bank, nothing would ever settle them.
    await this.replacePending(accountId, []);
    for (const pot of (await this.potAccounts(accountId)).values()) await this.replacePending(pot.id, []);
    await this.dropUnusedLink(account.bankLinkId);
    return this.getAccount(accountId);
  }
}
