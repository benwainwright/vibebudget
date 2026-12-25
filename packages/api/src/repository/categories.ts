import {
  RESERVED_CATEGORY_IDS,
  SPLIT_CATEGORY_ID,
  INCOME_CATEGORY_ID,
  type Assignment,
  type BudgetInput,
  type Category,
  type CategoryActivityItem,
  type CategoryGroup,
  type CategoryTarget,
  type TargetSnooze,
  type Month,
  type IsoDate,
  monthOf,
  type UpdateCategoryInput,
  type UpdateGroupInput,
} from '@budget/core';
import { and, asc, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { id, ON_BOOKS } from './shared.ts';
import { SplitStore } from './splits.ts';

/** Category groups and categories, their targets, and the money assigned to them. */
export class CategoryStore extends SplitStore {
  async listGroups(): Promise<CategoryGroup[]> {
    return this.db.select().from(schema.categoryGroups).orderBy(asc(schema.categoryGroups.sortOrder));
  }

  async createGroup(name: string): Promise<CategoryGroup> {
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.categoryGroups.sortOrder}), 0) + 1` })
      .from(schema.categoryGroups)) as [{ next: number }];
    const group = { id: id(), name, sortOrder: Number(next), potId: null };
    await this.db.insert(schema.categoryGroups).values(group);
    return group;
  }

  async updateGroup(groupId: string, changes: UpdateGroupInput): Promise<CategoryGroup> {
    await this.requirePotToHold(changes.potId);
    const [group] = await this.db.update(schema.categoryGroups).set(changes).where(eq(schema.categoryGroups.id, groupId)).returning();
    if (!group) throw new NotFoundError('Category group', groupId);
    return group;
  }

  /** Deletes a group and its categories, moving their transactions and assigned money to `moveTo` if given. */
  async deleteGroup(groupId: string, moveTo?: string): Promise<void> {
    const categories = await this.db
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, groupId));
    if (moveTo && categories.some((category) => category.id === moveTo)) {
      throw new BadRequestError('Move the money to a category outside the group you’re deleting');
    }
    for (const category of categories) {
      await this.deleteCategory(category.id, moveTo);
    }
    const deleted = await this.db
      .delete(schema.categoryGroups)
      .where(eq(schema.categoryGroups.id, groupId))
      .returning({ id: schema.categoryGroups.id });
    if (deleted.length === 0) throw new NotFoundError('Category group', groupId);
  }

  async listCategories(): Promise<Category[]> {
    return this.db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  }

  async createCategory(groupId: string, name: string): Promise<Category> {
    await this.requireGroup(groupId);
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.categories.sortOrder}), 0) + 1` })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, groupId))) as [{ next: number }];
    const category = { id: id(), groupId, name, sortOrder: Number(next), hidden: false, potId: null };
    await this.db.insert(schema.categories).values(category);
    return category;
  }

  async updateCategory(categoryId: string, changes: UpdateCategoryInput): Promise<Category> {
    if (changes.groupId) await this.requireGroup(changes.groupId);
    await this.requirePotToHold(changes.potId);
    const [category] = await this.db.update(schema.categories).set(changes).where(eq(schema.categories.id, categoryId)).returning();
    if (!category) throw new NotFoundError('Category', categoryId);
    return category;
  }

  /**
   * Deletes a category. With `moveTo`, its transactions (split parts too),
   * rules, schedules and assigned money move to that category. Without, its
   * transactions become uncategorised, its rules go, and splits with a part in
   * it are undone.
   */
  async deleteCategory(categoryId: string, moveTo?: string): Promise<void> {
    if (moveTo !== undefined) {
      if (moveTo === categoryId) throw new BadRequestError('Choose another category to move the money to');
      await this.requireCategory(moveTo, false);
      await this.requireCategory(categoryId, false);
      await this.db.update(schema.transactions).set({ categoryId: moveTo }).where(eq(schema.transactions.categoryId, categoryId));
      await this.db.update(schema.transactionSplits).set({ categoryId: moveTo }).where(eq(schema.transactionSplits.categoryId, categoryId));
      await this.db.update(schema.rules).set({ categoryId: moveTo }).where(eq(schema.rules.categoryId, categoryId));
      await this.db
        .update(schema.recurringTransactions)
        .set({ categoryId: moveTo })
        .where(eq(schema.recurringTransactions.categoryId, categoryId));
      await this.db.update(schema.accounts).set({ spentOn: moveTo }).where(eq(schema.accounts.spentOn, categoryId));
      await this.db
        .update(schema.pendingTransactions)
        .set({ categoryId: moveTo })
        .where(eq(schema.pendingTransactions.categoryId, categoryId));
      await this.replanSplits(categoryId, moveTo);
      for (const assignment of await this.db.select().from(schema.assignments).where(eq(schema.assignments.categoryId, categoryId))) {
        await this.db
          .insert(schema.assignments)
          .values({ month: assignment.month, categoryId: moveTo, amount: assignment.amount })
          .onConflictDoUpdate({
            target: [schema.assignments.month, schema.assignments.categoryId],
            set: { amount: sql`${schema.assignments.amount} + ${assignment.amount}` },
          });
      }
    } else {
      // Pots whose money counted as spent on it go back to transfers.
      for (const pot of await this.db
        .select({ id: schema.accounts.id })
        .from(schema.accounts)
        .where(eq(schema.accounts.spentOn, categoryId))) {
        await this.setPotSpending(pot.id, null);
      }
      // A split with a part in this category no longer adds up, so it's undone.
      const split = await this.db
        .selectDistinct({ id: schema.transactionSplits.transactionId })
        .from(schema.transactionSplits)
        .where(eq(schema.transactionSplits.categoryId, categoryId));
      for (const row of split) await this.undoSplit(row.id);
      // With none, they're the rules' and schedules' to fill in again.
      await this.db
        .update(schema.transactions)
        .set({ categoryId: null, categoryByHand: false })
        .where(eq(schema.transactions.categoryId, categoryId));
      await this.db
        .update(schema.pendingTransactions)
        .set({ categoryId: null, chosen: false })
        .where(eq(schema.pendingTransactions.categoryId, categoryId));
      // A rule that also renames the payee or sets a memo keeps doing that.
      await this.db
        .delete(schema.rules)
        .where(and(eq(schema.rules.categoryId, categoryId), isNull(schema.rules.payee), isNull(schema.rules.memo)));
      await this.db.update(schema.rules).set({ categoryId: null, transferAccountId: null }).where(eq(schema.rules.categoryId, categoryId));
      await this.db
        .update(schema.recurringTransactions)
        .set({ categoryId: null })
        .where(eq(schema.recurringTransactions.categoryId, categoryId));
      await this.replanSplits(categoryId, null);
    }
    const deleted = await this.db
      .delete(schema.categories)
      .where(eq(schema.categories.id, categoryId))
      .returning({ id: schema.categories.id });
    if (deleted.length === 0) throw new NotFoundError('Category', categoryId);
  }

  /** Moves parts of splits planned for scheduled payments to another category or, as they'd no longer add up, drops those splits. */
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

  protected async requireGroup(groupId: string): Promise<void> {
    const [group] = await this.db
      .select({ id: schema.categoryGroups.id })
      .from(schema.categoryGroups)
      .where(eq(schema.categoryGroups.id, groupId));
    if (!group) throw new NotFoundError('Category group', groupId);
  }

  async requireCategory(categoryId: string | null | undefined, allowReserved: boolean): Promise<void> {
    if (categoryId == null) return;
    if ((RESERVED_CATEGORY_IDS as readonly string[]).includes(categoryId)) {
      if (allowReserved) return;
      throw new BadRequestError(`Money cannot be assigned to "${categoryId}"`);
    }
    const [category] = await this.db
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(eq(schema.categories.id, categoryId));
    if (!category) throw new NotFoundError('Category', categoryId);
  }

  async reorderGroups(ids: readonly string[]): Promise<CategoryGroup[]> {
    await this.reorder(schema.categoryGroups, ids);
    return this.listGroups();
  }

  /** Puts categories in the order given. Each group lists its own in this order. */
  async reorderCategories(ids: readonly string[]): Promise<Category[]> {
    await this.reorder(schema.categories, ids);
    return this.listCategories();
  }

  async listTargets(): Promise<CategoryTarget[]> {
    return this.db.select().from(schema.categoryTargets);
  }

  /** Sets a category's target from a month on, until a later one; null ends it from that month. */
  async setTarget(month: Month, categoryId: string, target: Omit<CategoryTarget, 'categoryId' | 'month'>): Promise<CategoryTarget> {
    await this.requireCategory(categoryId, false);
    const [saved] = await this.db
      .insert(schema.categoryTargets)
      .values({ ...target, categoryId, month })
      .onConflictDoUpdate({ target: [schema.categoryTargets.categoryId, schema.categoryTargets.month], set: target })
      .returning();
    return saved as CategoryTarget;
  }

  /** Takes back the target set in a month, so the one from before it carries on. Nothing changes if that month set none. */
  async resetTarget(month: Month, categoryId: string): Promise<void> {
    await this.requireCategory(categoryId, false);
    await this.db
      .delete(schema.categoryTargets)
      .where(and(eq(schema.categoryTargets.categoryId, categoryId), eq(schema.categoryTargets.month, month)));
  }

  async listSnoozes(): Promise<TargetSnooze[]> {
    return this.db.select().from(schema.targetSnoozes);
  }

  /** Snoozes a category's target in one month, or wakes it again. */
  async snoozeTarget(month: Month, categoryId: string, snoozed: boolean): Promise<void> {
    await this.requireCategory(categoryId, false);
    if (snoozed) {
      await this.db.insert(schema.targetSnoozes).values({ categoryId, month }).onConflictDoNothing();
    } else {
      await this.db
        .delete(schema.targetSnoozes)
        .where(and(eq(schema.targetSnoozes.categoryId, categoryId), eq(schema.targetSnoozes.month, month)));
    }
  }

  async listAssignments(): Promise<Assignment[]> {
    return this.db.select().from(schema.assignments);
  }

  async getAssigned(month: Month, categoryId: string): Promise<number> {
    const [row] = await this.db
      .select({ amount: schema.assignments.amount })
      .from(schema.assignments)
      .where(and(eq(schema.assignments.month, month), eq(schema.assignments.categoryId, categoryId)));
    return row?.amount ?? 0;
  }

  /** Takes back everything assigned in a month, so it's all Ready to Assign again. */
  async clearAssignments(month: Month): Promise<void> {
    await this.db.delete(schema.assignments).where(eq(schema.assignments.month, month));
  }

  /** Sets how much is assigned to a category in a month. */
  async assign(month: Month, categoryId: string, amount: number): Promise<Assignment> {
    await this.requireCategory(categoryId, false);
    if (amount === 0) {
      await this.db
        .delete(schema.assignments)
        .where(and(eq(schema.assignments.month, month), eq(schema.assignments.categoryId, categoryId)));
    } else {
      await this.db
        .insert(schema.assignments)
        .values({ month, categoryId, amount })
        .onConflictDoUpdate({ target: [schema.assignments.month, schema.assignments.categoryId], set: { amount } });
    }
    return { month, categoryId, amount };
  }

  /**
   * Moves assigned money from one category to another within a month.
   * INCOME_CATEGORY_ID stands for Ready to Assign, which is whatever isn't
   * assigned, so that side needs no change.
   */
  async moveMoney(month: Month, fromCategoryId: string, toCategoryId: string, amount: number): Promise<void> {
    const sides = (
      [
        [fromCategoryId, -amount],
        [toCategoryId, amount],
      ] as const
    ).filter(([categoryId]) => categoryId !== INCOME_CATEGORY_ID);
    for (const [categoryId] of sides) await this.requireCategory(categoryId, false);
    for (const [categoryId, change] of sides) await this.assign(month, categoryId, (await this.getAssigned(month, categoryId)) + change);
  }

  /**
   * The month budgeting starts: the first month anything was assigned in, or
   * this month if nothing has been. Imported history before then isn't
   * budgeted month by month: it only adds up to what you started with.
   */
  async budgetStart(today: IsoDate): Promise<Month> {
    const [row] = await this.db.select({ month: sql<string | null>`min(${schema.assignments.month})` }).from(schema.assignments);
    const current = monthOf(today);
    return row?.month && row.month < current ? row.month : current;
  }

  /**
   * Everything the budget maths needs. Spending before the budget starts
   * would otherwise show as years of overspending, so it is folded, with
   * everything else before the start, into one opening amount of income.
   */
  async budgetInput(today: IsoDate): Promise<BudgetInput> {
    const start = await this.budgetStart(today);
    const from = `${start}-01`;
    const onBudget = and(eq(schema.accounts.onBudget, true), ON_BOOKS);
    const [groups, categories, assignments, targets, snoozes, whole, parts, [before]] = await Promise.all([
      this.listGroups(),
      this.listCategories(),
      this.listAssignments(),
      this.listTargets(),
      this.listSnoozes(),
      // Summed per month and category in the database, so the budget never loads every transaction.
      this.db
        .select({
          month: sql<string>`substr(${schema.transactions.date}, 1, 7)`.as('month'),
          categoryId: schema.transactions.categoryId,
          amount: sql<string>`sum(${schema.transactions.amount})`,
          count: sql<string>`count(*)`,
        })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(
          and(onBudget, gte(schema.transactions.date, from), sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`),
        )
        .groupBy(sql`month`, schema.transactions.categoryId),
      // The parts of split transactions count towards their own categories.
      this.db
        .select({
          month: sql<string>`substr(${schema.transactions.date}, 1, 7)`.as('month'),
          categoryId: schema.transactionSplits.categoryId,
          amount: sql<string>`sum(${schema.transactionSplits.amount})`,
          count: sql<string>`count(*)`,
        })
        .from(schema.transactionSplits)
        .innerJoin(schema.transactions, eq(schema.transactionSplits.transactionId, schema.transactions.id))
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(onBudget, gte(schema.transactions.date, from)))
        .groupBy(sql`month`, schema.transactionSplits.categoryId),
      this.db
        .select({ amount: sql<string | null>`sum(${schema.transactions.amount})` })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(onBudget, lt(schema.transactions.date, from))),
    ]);
    const opening = Number(before?.amount ?? 0);
    const rows = [...whole, ...parts];
    if (opening !== 0) rows.push({ month: start, categoryId: INCOME_CATEGORY_ID, amount: String(opening), count: '1' });
    return {
      groups,
      categories,
      assignments,
      targets,
      snoozes,
      transactions: rows.map((row) => ({
        date: `${row.month}-01`,
        categoryId: row.categoryId,
        amount: Number(row.amount),
        count: Number(row.count),
      })),
    };
  }

  /**
   * What a category's activity in a month is made of, newest first. Counted
   * as `budgetInput` counts it, so it adds up to the amount on the budget:
   * nothing from before the budget starts, which is part of its opening money.
   */
  async categoryActivity(month: Month, categoryId: string, today: IsoDate): Promise<CategoryActivityItem[]> {
    await this.requireCategory(categoryId, false);
    if (month < (await this.budgetStart(today))) return [];
    const { transactions, transactionSplits, accounts } = schema;
    const counted = and(eq(accounts.onBudget, true), ON_BOOKS, sql`substr(${transactions.date}, 1, 7) = ${month}`);
    const newest = [desc(transactions.date), desc(transactions.createdAt), desc(transactions.id)];
    const columns = { date: transactions.date, createdAt: transactions.createdAt, account: accounts.name };
    const [whole, parts] = await Promise.all([
      this.db
        .select({ ...columns, id: transactions.id, payee: transactions.payee, amount: transactions.amount })
        .from(transactions)
        .innerJoin(accounts, eq(transactions.accountId, accounts.id))
        .where(and(counted, eq(transactions.categoryId, categoryId)))
        .orderBy(...newest),
      this.db
        .select({
          ...columns,
          id: transactionSplits.id,
          // A part without a payee of its own has the whole transaction's.
          payee: sql<string>`coalesce(nullif(${transactionSplits.payee}, ''), ${transactions.payee})`,
          amount: transactionSplits.amount,
        })
        .from(transactionSplits)
        .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
        .innerJoin(accounts, eq(transactions.accountId, accounts.id))
        .where(and(counted, eq(transactionSplits.categoryId, categoryId)))
        .orderBy(...newest, asc(transactionSplits.sortOrder)),
    ]);
    return [...whole.map((row) => ({ ...row, split: false })), ...parts.map((row) => ({ ...row, split: true }))]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .map(({ createdAt: _, ...item }) => item);
  }
}
