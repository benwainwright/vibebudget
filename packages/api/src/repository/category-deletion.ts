import { BadRequestError, NotFoundError } from '../errors.ts';
import * as schema from '../db/schema.ts';
import { eq, sql, and, isNull } from 'drizzle-orm';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

export class CategoryDeletionStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  async deleteCategory(categoryId: string, moveTo?: string): Promise<void> {
    if (moveTo === undefined) await this.leaveUncategorised(categoryId);
    else await this.moveEverything(categoryId, moveTo);
    const deleted = await this.db
      .delete(schema.categories)
      .where(eq(schema.categories.id, categoryId))
      .returning({ id: schema.categories.id });
    if (deleted.length === 0) throw new NotFoundError('Category', categoryId);
  }

  private async moveEverything(categoryId: string, moveTo: string): Promise<void> {
    if (moveTo === categoryId) throw new BadRequestError('Choose another category to move the money to');
    await this.repository.categories.requireCategory(moveTo, false);
    await this.repository.categories.requireCategory(categoryId, false);
    const categorised = [
      schema.transactions,
      schema.transactionSplits,
      schema.rules,
      schema.recurringTransactions,
      schema.pendingTransactions,
    ];
    for (const table of categorised) await this.db.update(table).set({ categoryId: moveTo }).where(eq(table.categoryId, categoryId));
    await this.db.update(schema.accounts).set({ spentOn: moveTo }).where(eq(schema.accounts.spentOn, categoryId));
    await this.replanSplits(categoryId, moveTo);
    await this.moveAssignments(categoryId, moveTo);
  }

  private async moveAssignments(categoryId: string, moveTo: string): Promise<void> {
    const { assignments } = schema;
    for (const { month, amount } of await this.db.select().from(assignments).where(eq(assignments.categoryId, categoryId))) {
      await this.db
        .insert(assignments)
        .values({ month, categoryId: moveTo, amount })
        .onConflictDoUpdate({
          target: [assignments.month, assignments.categoryId],
          set: { amount: sql`${assignments.amount} + ${amount}` },
        });
    }
  }

  private async leaveUncategorised(categoryId: string): Promise<void> {
    await this.stopPotsSpendingOn(categoryId);
    await this.undoSplitsWith(categoryId);
    await this.db
      .update(schema.transactions)
      .set({ categoryId: null, categoryByHand: false })
      .where(eq(schema.transactions.categoryId, categoryId));
    await this.db
      .update(schema.pendingTransactions)
      .set({ categoryId: null, chosen: false })
      .where(eq(schema.pendingTransactions.categoryId, categoryId));
    await this.dropFromRules(categoryId);
    await this.db
      .update(schema.recurringTransactions)
      .set({ categoryId: null })
      .where(eq(schema.recurringTransactions.categoryId, categoryId));
    await this.replanSplits(categoryId, null);
  }

  private async stopPotsSpendingOn(categoryId: string): Promise<void> {
    const { accounts } = schema;
    const pots = await this.db.select({ id: accounts.id }).from(accounts).where(eq(accounts.spentOn, categoryId));
    for (const pot of pots) await this.repository.pots.setPotSpending(pot.id, null);
  }

  private async undoSplitsWith(categoryId: string): Promise<void> {
    const { transactionSplits } = schema;
    const split = await this.db
      .selectDistinct({ id: transactionSplits.transactionId })
      .from(transactionSplits)
      .where(eq(transactionSplits.categoryId, categoryId));
    for (const row of split) await this.repository.splits.undoSplit(row.id);
  }

  private async dropFromRules(categoryId: string): Promise<void> {
    const { rules } = schema;
    const forCategory = eq(rules.categoryId, categoryId);
    await this.db.delete(rules).where(and(forCategory, isNull(rules.payee), isNull(rules.memo)));
    await this.db.update(rules).set({ categoryId: null, transferAccountId: null }).where(forCategory);
  }

  private async replanSplits(categoryId: string, moveTo: string | null): Promise<void> {
    for (const { recurringId, due, splits } of await this.db.select().from(schema.paymentChanges)) {
      if (!splits.some((part) => part.categoryId === categoryId)) continue;
      await this.db
        .update(schema.paymentChanges)
        .set({
          splits: moveTo === null ? [] : splits.map((part) => (part.categoryId === categoryId ? { ...part, categoryId: moveTo } : part)),
        })
        .where(and(eq(schema.paymentChanges.recurringId, recurringId), eq(schema.paymentChanges.due, due)));
    }
  }
}
