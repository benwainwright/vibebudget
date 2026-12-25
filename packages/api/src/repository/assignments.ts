import { type Assignment, type Month, INCOME_CATEGORY_ID, type IsoDate, monthOf } from '@budget/core';
import * as schema from '../db/schema.ts';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** The money assigned to categories. */
export class AssignmentsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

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
    await this.repository.categories.requireCategory(categoryId, false);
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
    for (const [categoryId] of sides) await this.repository.categories.requireCategory(categoryId, false);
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
}
