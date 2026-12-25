import { type PendingTransaction, withShownPayee, RESERVED_CATEGORY_IDS, TRANSFER_CATEGORY_ID, SPLIT_CATEGORY_ID } from '@budget/core';
import * as schema from '../db/schema.ts';
import { eq, desc, asc, and, isNotNull, notInArray, inArray } from 'drizzle-orm';
import { pendingKey, type ImportedTransaction, type PendingKey } from './shared.ts';
import { NotFoundError, BadRequestError } from '../errors.ts';
import type { IsoDate, Minor } from '@budget/core';
import type { TransactionRow } from './shared.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

const isSpending = (categoryId: string | null): categoryId is string =>
  categoryId !== null && !(RESERVED_CATEGORY_IDS as readonly string[]).includes(categoryId);

interface PendingChoice {
  categoryId: string;
  transferAccountId: string | null;
  categoryByHand: true;
}

interface PendingCategoryChoice {
  categoryId: string | null;
  transferAccountId: string | null;
}

interface PendingSpending extends PendingKey {
  date: IsoDate;
  amount: Minor;
  categoryId: string;
}

const isPayment = ({ accountId, importId }: PendingKey) =>
  and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, importId));

const bankDetails = ({ date, amount, payee, memo, recurringId = null }: ImportedTransaction) => ({
  date,
  amount,
  payee,
  memo,
  recurringId,
});

const suggestedCategory = ({ categoryId = null, transferAccountId = null }: ImportedTransaction) => ({ categoryId, transferAccountId });

function pendingRow(accountId: string, payment: ImportedTransaction, chosen: PendingTransaction | undefined) {
  const { categoryId, transferAccountId } = chosen ?? suggestedCategory(payment);
  return { ...bankDetails(payment), accountId, importId: payment.importId, categoryId, transferAccountId, chosen: chosen !== undefined };
}

export class PendingStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  async listPending(accountId?: string): Promise<PendingTransaction[]> {
    const [rows, taken] = await Promise.all([
      this.db
        .select()
        .from(schema.pendingTransactions)
        .where(accountId ? eq(schema.pendingTransactions.accountId, accountId) : undefined)
        .orderBy(desc(schema.pendingTransactions.date), asc(schema.pendingTransactions.importId)),
      this.repository.pendingPairs.pendingTaken(),
    ]);
    return rows.map((row) => {
      const typed = taken.get(pendingKey(row));
      return withShownPayee<PendingTransaction>(
        typed ? { ...row, payee: typed.payee, categoryId: typed.categoryId, transferAccountId: null, typedId: typed.id } : row,
      );
    });
  }

  async pendingChoices(accountId: string): Promise<Map<string, PendingChoice>> {
    const categoryIds = new Set((await this.repository.categories.listCategories()).map((category) => category.id));
    const choices = new Map<string, PendingChoice>();
    for (const row of await this.listPending(accountId)) {
      const { categoryId, transferAccountId } = row;
      if (!row.chosen || categoryId === null) continue;
      const known = categoryIds.has(categoryId) || (RESERVED_CATEGORY_IDS as readonly string[]).includes(categoryId);
      if (!known || (categoryId === TRANSFER_CATEGORY_ID && !transferAccountId)) continue;
      choices.set(row.importId, { categoryId, transferAccountId, categoryByHand: true });
    }
    return choices;
  }

  async oldestPending(): Promise<Map<string, IsoDate>> {
    return new Map((await this.listPending()).map((payment) => [payment.accountId, payment.date]));
  }

  async replacePending(accountId: string, incoming: readonly ImportedTransaction[]): Promise<void> {
    const { pendingTransactions } = schema;
    const pending = await this.notYetBooked(accountId, incoming);
    const chosen = new Map((await this.listPending(accountId)).filter((row) => row.chosen).map((row) => [row.importId, row]));
    await this.db.delete(pendingTransactions).where(eq(pendingTransactions.accountId, accountId));
    await this.waitAgainUnlessAmong(accountId, pending);
    if (pending.length === 0) return;
    await this.db
      .insert(pendingTransactions)
      .values(pending.map((payment) => pendingRow(accountId, payment, chosen.get(payment.importId))))
      .onConflictDoNothing();
    await this.repository.pendingPairs.pairPendingByItself(accountId);
  }

  private async waitAgainUnlessAmong(accountId: string, pending: readonly ImportedTransaction[]): Promise<void> {
    const { transactions } = schema;
    const importIds = pending.map((payment) => payment.importId);
    await this.db
      .update(transactions)
      .set({ pendingImportId: null })
      .where(
        and(
          eq(transactions.accountId, accountId),
          isNotNull(transactions.pendingImportId),
          importIds.length > 0 ? notInArray(transactions.pendingImportId, importIds) : undefined,
        ),
      );
  }

  async savePending(accountId: string, payment: ImportedTransaction): Promise<void> {
    const { pendingTransactions } = schema;
    if ((await this.notYetBooked(accountId, [payment])).length === 0) return;
    const [existing] = await this.db
      .select()
      .from(pendingTransactions)
      .where(isPayment({ accountId, importId: payment.importId }));
    const changes = { ...bankDetails(payment), ...(existing?.chosen ? {} : suggestedCategory(payment)) };
    await this.db
      .insert(pendingTransactions)
      .values(pendingRow(accountId, payment, undefined))
      .onConflictDoUpdate({ target: [pendingTransactions.accountId, pendingTransactions.importId], set: changes });
    await this.repository.pendingPairs.pairPendingByItself(accountId);
  }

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

  async pendingSpending(): Promise<PendingSpending[]> {
    const [payments, accounts] = await Promise.all([
      this.listPending(),
      this.db.select({ id: schema.accounts.id }).from(schema.accounts).where(eq(schema.accounts.onBudget, true)),
    ]);
    const onBudget = new Set(accounts.map((account) => account.id));
    const spent = payments.filter((payment) => payment.amount < 0 && onBudget.has(payment.accountId));
    const splitParts = await this.partsOfSplits(spent);
    return spent.flatMap(({ accountId, importId, date, amount, categoryId, typedId }) => {
      const parts =
        categoryId === SPLIT_CATEGORY_ID ? splitParts.filter((part) => part.transactionId === typedId) : [{ categoryId, amount }];
      return parts.flatMap((part) =>
        isSpending(part.categoryId) ? [{ accountId, importId, date, amount: part.amount, categoryId: part.categoryId }] : [],
      );
    });
  }

  private async partsOfSplits(payments: readonly PendingTransaction[]) {
    const { transactionSplits } = schema;
    const split = payments.filter((payment) => payment.categoryId === SPLIT_CATEGORY_ID).map((payment) => payment.typedId as string);
    if (split.length === 0) return [];
    return this.db.select().from(transactionSplits).where(inArray(transactionSplits.transactionId, split));
  }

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

  async categorisePending(accountId: string, importId: string, choice: PendingCategoryChoice): Promise<PendingTransaction> {
    const { pendingTransactions } = schema;
    const payment = { accountId, importId };
    const [row] = await this.db.select().from(pendingTransactions).where(isPayment(payment));
    if (!row) throw new NotFoundError('Pending payment', importId);
    await this.requireCanChoose(accountId, choice);
    const typed = (await this.repository.pendingPairs.pendingTaken()).get(pendingKey(payment));
    if (typed) return this.categoriseTyped(typed, payment, choice);
    const [updated] = await this.db
      .update(pendingTransactions)
      .set({ categoryId: choice.categoryId, transferAccountId: choice.transferAccountId, chosen: true })
      .where(isPayment(payment))
      .returning();
    return withShownPayee(updated as PendingTransaction);
  }

  private async requireCanChoose(accountId: string, { categoryId, transferAccountId }: PendingCategoryChoice): Promise<void> {
    if (categoryId === SPLIT_CATEGORY_ID) throw new BadRequestError('A payment can be split once it settles');
    await this.repository.categories.requireCategory(categoryId, true);
    if (transferAccountId) await this.repository.accounts.requireTransferAccount(accountId, transferAccountId);
  }

  private async categoriseTyped(
    typed: TransactionRow,
    { accountId, importId }: PendingKey,
    { categoryId, transferAccountId }: PendingCategoryChoice,
  ): Promise<PendingTransaction> {
    if (typed.categoryId === SPLIT_CATEGORY_ID) throw new BadRequestError('Change the split on the home page’s list, once it settles');
    if (transferAccountId) throw new BadRequestError('A payment typed in can’t be a transfer');
    await this.db
      .update(schema.transactions)
      .set({ categoryId, categoryByHand: categoryId !== null })
      .where(eq(schema.transactions.id, typed.id));
    return (await this.listPending(accountId)).find((payment) => payment.importId === importId) as PendingTransaction;
  }
}
