import { BadRequestError, NotFoundError } from '#src/errors.ts';
import * as schema from '#src/db/schema.ts';
import { eq, sql, and, isNull } from 'drizzle-orm';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

export class CategoryDeletionStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async deleteCategory(categoryId: string, moveTo?: string): Promise<void> {
    if (moveTo === undefined) {
      await this.leaveUncategorised(categoryId);
    } else {
      await this.moveEverything(categoryId, moveTo);
    }
    const deleted = await this.database
      .delete(schema.categories)
      .where(eq(schema.categories.id, categoryId))
      .returning({ id: schema.categories.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Category', categoryId);
    }
  }

  private async moveEverything(categoryId: string, moveTo: string): Promise<void> {
    if (moveTo === categoryId) {
      throw new BadRequestError('Choose another category to move the money to');
    }
    await this.repository.categories.requireCategory(moveTo, false);
    await this.repository.categories.requireCategory(categoryId, false);
    const categorised = [
      schema.transactions,
      schema.transactionSplits,
      schema.rules,
      schema.recurringTransactions,
      schema.pendingTransactions,
    ];
    for (const table of categorised) {
      await this.database
        .update(table)
        .set({ categoryId: moveTo })
        .where(eq(table.categoryId, categoryId));
    }
    await this.database
      .update(schema.accounts)
      .set({ spentOn: moveTo })
      .where(eq(schema.accounts.spentOn, categoryId));
    await this.replanSplits(categoryId, moveTo);
    await this.moveAssignments(categoryId, moveTo);
  }

  private async moveAssignments(categoryId: string, moveTo: string): Promise<void> {
    const { assignments } = schema;
    const moving = await this.database
      .select()
      .from(assignments)
      .where(eq(assignments.categoryId, categoryId));
    for (const { month, amount } of moving) {
      await this.database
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
    await this.database
      .update(schema.transactions)
      .set({ categoryId: null, categoryByHand: false })
      .where(eq(schema.transactions.categoryId, categoryId));
    await this.database
      .update(schema.pendingTransactions)
      .set({ categoryId: null, chosen: false })
      .where(eq(schema.pendingTransactions.categoryId, categoryId));
    await this.dropFromRules(categoryId);
    await this.database
      .update(schema.recurringTransactions)
      .set({ categoryId: null })
      .where(eq(schema.recurringTransactions.categoryId, categoryId));
    await this.replanSplits(categoryId, null);
  }

  private async stopPotsSpendingOn(categoryId: string): Promise<void> {
    const { accounts } = schema;
    const pots = await this.database
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.spentOn, categoryId));
    for (const pot of pots) {
      await this.repository.pots.setPotSpending(pot.id, null);
    }
  }

  private async undoSplitsWith(categoryId: string): Promise<void> {
    const { transactionSplits } = schema;
    const split = await this.database
      .selectDistinct({ id: transactionSplits.transactionId })
      .from(transactionSplits)
      .where(eq(transactionSplits.categoryId, categoryId));
    for (const row of split) {
      await this.repository.splits.undoSplit(row.id);
    }
  }

  private async dropFromRules(categoryId: string): Promise<void> {
    const { rules } = schema;
    const forCategory = eq(rules.categoryId, categoryId);
    await this.database
      .delete(rules)
      .where(and(forCategory, isNull(rules.payee), isNull(rules.memo)));
    await this.database
      .update(rules)
      .set({ categoryId: null, transferAccountId: null })
      .where(forCategory);
  }

  private async replanSplits(categoryId: string, moveTo: string | null): Promise<void> {
    const changed = await this.database.select().from(schema.paymentChanges);
    for (const { recurringId, due, splits } of changed) {
      if (splits.every((part) => part.categoryId !== categoryId)) {
        continue;
      }
      await this.database
        .update(schema.paymentChanges)
        .set({
          splits:
            moveTo === null
              ? []
              : splits.map((part) =>
                  part.categoryId === categoryId ? { ...part, categoryId: moveTo } : part,
                ),
        })
        .where(
          and(
            eq(schema.paymentChanges.recurringId, recurringId),
            eq(schema.paymentChanges.due, due),
          ),
        );
    }
  }
}
