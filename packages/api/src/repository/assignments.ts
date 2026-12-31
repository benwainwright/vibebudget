import { type Assignment, type Month, INCOME_CATEGORY_ID, type IsoDate, getMonthOf, hasText } from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

interface MoveMoneyInput {
  month: Month;
  fromCategoryId: string;
  toCategoryId: string;
  amount: number;
}

export class AssignmentsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async listAssignments(): Promise<Assignment[]> {
    return this.database.select().from(schema.assignments);
  }

  public async getAssigned(month: Month, categoryId: string): Promise<number> {
    const [row] = await this.database
      .select({ amount: schema.assignments.amount })
      .from(schema.assignments)
      .where(and(eq(schema.assignments.month, month), eq(schema.assignments.categoryId, categoryId)));
    return row?.amount ?? 0;
  }

  public async clearAssignments(month: Month): Promise<void> {
    await this.database.delete(schema.assignments).where(eq(schema.assignments.month, month));
  }

  public async assign({ month, categoryId, amount }: { month: Month; categoryId: string; amount: number }): Promise<Assignment> {
    await this.repository.categories.requireCategory(categoryId, false);
    if (amount === 0) {
      await this.database
        .delete(schema.assignments)
        .where(and(eq(schema.assignments.month, month), eq(schema.assignments.categoryId, categoryId)));
    } else {
      await this.database
        .insert(schema.assignments)
        .values({ month, categoryId, amount })
        .onConflictDoUpdate({ target: [schema.assignments.month, schema.assignments.categoryId], set: { amount } });
    }
    return { month, categoryId, amount };
  }

  public async moveMoney({ month, fromCategoryId, toCategoryId, amount }: MoveMoneyInput): Promise<void> {
    const sides = (
      [
        [fromCategoryId, -amount],
        [toCategoryId, amount],
      ] as const
    ).filter(([categoryId]) => categoryId !== INCOME_CATEGORY_ID);
    await this.addToAssigned(sides.map(([categoryId, change]) => ({ month, categoryId, amount: change })));
  }

  public async addToAssigned(changes: readonly Assignment[]): Promise<void> {
    await this.repository.runAtOnce(async ({ assignments }) => {
      for (const { month, categoryId, amount } of changes) {
        await assignments.assign({ month, categoryId, amount: (await assignments.getAssigned(month, categoryId)) + amount });
      }
    });
  }

  public async loadBudgetStart(today: IsoDate): Promise<Month> {
    const [row] = await this.database.select({ month: sql<string | null>`min(${schema.assignments.month})` }).from(schema.assignments);
    const current = getMonthOf(today);
    return hasText(row?.month) && row.month < current ? row.month : current;
  }
}
