import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { type PendingTransaction, withShownPayee, RESERVED_CATEGORY_IDS, TRANSFER_CATEGORY_ID, SPLIT_CATEGORY_ID } from '@budget/core';
import * as schema from '../db/schema.ts';
import { eq, desc, asc, and, isNotNull, notInArray, inArray } from 'drizzle-orm';
import { pendingKey, type ImportedTransaction, type PendingKey } from './shared.ts';
import { NotFoundError, BadRequestError } from '../errors.ts';
import type { IsoDate, Minor } from '@budget/core';
import type { TransactionRow } from './shared.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './repository.ts';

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

const ofPayment = ({ accountId, importId }: PendingKey) =>
  and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, importId));

const bankDetails = ({ date, amount, payee, memo, recurringId = null }: ImportedTransaction) => ({
  date,
  amount,
  payee,
  memo,
  recurringId,
});

const suggestedCategory = ({ categoryId = null, transferAccountId = null }: ImportedTransaction) => ({ categoryId, transferAccountId });

interface PendingRowInput {
  accountId: string;
  payment: ImportedTransaction;
  chosen: PendingTransaction | undefined;
}

function pendingRow({ accountId, payment, chosen }: PendingRowInput) {
  const { categoryId, transferAccountId } = chosen ?? suggestedCategory(payment);
  return { ...bankDetails(payment), accountId, importId: payment.importId, categoryId, transferAccountId, chosen: chosen !== undefined };
}

interface CategorisePendingInput {
  accountId: string;
  importId: string;
  choice: PendingCategoryChoice;
}

interface CategoriseTypedInput {
  typed: TransactionRow;
  pendingKey: PendingKey;
  pendingCategoryChoice: PendingCategoryChoice;
}

const amongImports = (
  table: { accountId: AnyPgColumn; importId: AnyPgColumn },
  { accountId, importIds }: { accountId: string; importIds: string[] },
) => and(eq(table.accountId, accountId), inArray(table.importId, importIds));

export class PendingStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  private async waitAgainUnlessAmong(accountId: string, pending: readonly ImportedTransaction[]): Promise<void> {
    const { transactions } = schema;
    const importIds = pending.map((payment) => payment.importId);
    await this.database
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

  private async notYetBooked(accountId: string, payments: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    if (payments.length === 0) return [];
    const importIds = payments.map((payment) => payment.importId);
    const [booked, deleted] = await Promise.all([
      this.database
        .select({ importId: schema.transactions.importId })
        .from(schema.transactions)
        .where(amongImports(schema.transactions, { accountId, importIds })),
      this.database
        .select({ importId: schema.deletedImports.importId })
        .from(schema.deletedImports)
        .where(amongImports(schema.deletedImports, { accountId, importIds })),
    ]);
    const known = new Set([...booked, ...deleted].map((row) => row.importId));
    return payments.filter((payment) => !known.has(payment.importId));
  }

  private async partsOfSplits(payments: readonly PendingTransaction[]) {
    const { transactionSplits } = schema;
    const split = payments.filter((payment) => payment.categoryId === SPLIT_CATEGORY_ID).map((payment) => payment.typedId as string);
    return split.length === 0 ? [] : this.database.select().from(transactionSplits).where(inArray(transactionSplits.transactionId, split));
  }

  private async requireCanChoose(accountId: string, { categoryId, transferAccountId }: PendingCategoryChoice): Promise<void> {
    if (categoryId === SPLIT_CATEGORY_ID) throw new BadRequestError('A payment can be split once it settles');
    await this.repository.categories.requireCategory(categoryId, true);
    if (transferAccountId) await this.repository.accounts.requireTransferAccount(accountId, transferAccountId);
  }

  private async categoriseTyped({
    typed,
    pendingKey: { accountId, importId },
    pendingCategoryChoice: { categoryId, transferAccountId },
  }: CategoriseTypedInput): Promise<PendingTransaction> {
    if (typed.categoryId === SPLIT_CATEGORY_ID) throw new BadRequestError('Change the split on the home page’s list, once it settles');
    if (transferAccountId) throw new BadRequestError('A payment typed in can’t be a transfer');
    await this.database
      .update(schema.transactions)
      .set({ categoryId, categoryByHand: categoryId !== null })
      .where(eq(schema.transactions.id, typed.id));
    const pending = await this.listPending(accountId);
    return pending.find((payment) => payment.importId === importId) as PendingTransaction;
  }

  public async listPending(accountId?: string): Promise<PendingTransaction[]> {
    const [rows, taken] = await Promise.all([
      this.database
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

  public async pendingChoices(accountId: string): Promise<Map<string, PendingChoice>> {
    const categories = await this.repository.categories.listCategories();
    const categoryIds = new Set(categories.map((category) => category.id));
    const choices = new Map<string, PendingChoice>();
    const pending = await this.listPending(accountId);
    for (const row of pending) {
      const { categoryId, transferAccountId } = row;
      if (categoryId === null || !row.chosen) continue;
      const isKnown = categoryIds.has(categoryId) || (RESERVED_CATEGORY_IDS as readonly string[]).includes(categoryId);
      if (!isKnown || (categoryId === TRANSFER_CATEGORY_ID && !transferAccountId)) continue;
      choices.set(row.importId, { categoryId, transferAccountId, categoryByHand: true });
    }
    return choices;
  }

  public async oldestPending(): Promise<Map<string, IsoDate>> {
    const pending = await this.listPending();
    return new Map(pending.map((payment) => [payment.accountId, payment.date]));
  }

  public async replacePending(accountId: string, incoming: readonly ImportedTransaction[]): Promise<void> {
    const { pendingTransactions } = schema;
    const pending = await this.notYetBooked(accountId, incoming);
    const earlier = await this.listPending(accountId);
    const chosen = new Map(earlier.filter((row) => row.chosen).map((row) => [row.importId, row]));
    await this.database.delete(pendingTransactions).where(eq(pendingTransactions.accountId, accountId));
    await this.waitAgainUnlessAmong(accountId, pending);
    if (pending.length === 0) return;
    await this.database
      .insert(pendingTransactions)
      .values(pending.map((payment) => pendingRow({ accountId, payment, chosen: chosen.get(payment.importId) })))
      .onConflictDoNothing();
    await this.repository.pendingPairs.pairPendingByItself(accountId);
  }

  public async savePending(accountId: string, payment: ImportedTransaction): Promise<void> {
    const { pendingTransactions } = schema;
    const unbooked = await this.notYetBooked(accountId, [payment]);
    if (unbooked.length === 0) return;
    const [existing] = await this.database
      .select()
      .from(pendingTransactions)
      .where(ofPayment({ accountId, importId: payment.importId }));
    const changes = { ...bankDetails(payment), ...(!existing?.chosen && suggestedCategory(payment)) };
    await this.database
      .insert(pendingTransactions)
      .values(pendingRow({ accountId, payment, chosen: undefined }))
      .onConflictDoUpdate({ target: [pendingTransactions.accountId, pendingTransactions.importId], set: changes });
    await this.repository.pendingPairs.pairPendingByItself(accountId);
  }

  public async pendingSpending(): Promise<PendingSpending[]> {
    const [payments, accounts] = await Promise.all([
      this.listPending(),
      this.database.select({ id: schema.accounts.id }).from(schema.accounts).where(eq(schema.accounts.onBudget, true)),
    ]);
    const onBudget = new Set(accounts.map((account) => account.id));
    const spent = payments.filter((payment) => payment.amount < 0 && onBudget.has(payment.accountId));
    const splitParts = await this.partsOfSplits(spent);
    return spent.flatMap(({ accountId, importId, date, amount, categoryId, typedId }) => {
      const parts =
        categoryId === SPLIT_CATEGORY_ID ? splitParts.filter((part) => part.transactionId === typedId) : [{ categoryId, amount }];
      return parts
        .filter((part) => isSpending(part.categoryId))
        .map((part) => ({ accountId, importId, date, amount: part.amount, categoryId: part.categoryId as string }));
    });
  }

  public async spentCategories(accountId: string, importId: string): Promise<string[]> {
    const { transactions, transactionSplits } = schema;
    const [settled, pending] = await Promise.all([
      this.database
        .select({ whole: transactions.categoryId, part: transactionSplits.categoryId })
        .from(transactions)
        .leftJoin(transactionSplits, eq(transactionSplits.transactionId, transactions.id))
        .where(amongImports(transactions, { accountId, importIds: [importId] })),
      this.pendingSpending(),
    ]);
    return [
      ...settled.map((row) => row.part ?? row.whole),
      ...pending.filter((row) => row.accountId === accountId && row.importId === importId).map((row) => row.categoryId),
    ].filter(isSpending);
  }

  public async removePending(accountId: string, importId: string): Promise<void> {
    await this.database
      .update(schema.transactions)
      .set({ pendingImportId: null })
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          eq(schema.transactions.awaitingBank, true),
          eq(schema.transactions.pendingImportId, importId),
        ),
      );
    await this.database
      .delete(schema.pendingTransactions)
      .where(and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, importId)));
  }

  public async categorisePending({ accountId, importId, choice }: CategorisePendingInput): Promise<PendingTransaction> {
    const { pendingTransactions } = schema;
    const payment = { accountId, importId };
    const [row] = await this.database.select().from(pendingTransactions).where(ofPayment(payment));
    if (!row) throw new NotFoundError('Pending payment', importId);
    await this.requireCanChoose(accountId, choice);
    const takenPayments = await this.repository.pendingPairs.pendingTaken();
    const typed = takenPayments.get(pendingKey(payment));
    if (typed) return this.categoriseTyped({ typed, pendingKey: payment, pendingCategoryChoice: choice });
    const [updated] = await this.database
      .update(pendingTransactions)
      .set({ categoryId: choice.categoryId, transferAccountId: choice.transferAccountId, chosen: true })
      .where(ofPayment(payment))
      .returning();
    return withShownPayee(updated as PendingTransaction);
  }
}
