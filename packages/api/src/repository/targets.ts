import type { CategoryTarget, Month, TargetSnooze } from '@budget/core';
import * as schema from '../db/schema.ts';
import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** Categories' targets. */
export class TargetsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  async listTargets(): Promise<CategoryTarget[]> {
    return this.db.select().from(schema.categoryTargets);
  }

  /** Sets a category's target from a month on, until a later one; null ends it from that month. */
  async setTarget(month: Month, categoryId: string, target: Omit<CategoryTarget, 'categoryId' | 'month'>): Promise<CategoryTarget> {
    await this.repository.categories.requireCategory(categoryId, false);
    const [saved] = await this.db
      .insert(schema.categoryTargets)
      .values({ ...target, categoryId, month })
      .onConflictDoUpdate({ target: [schema.categoryTargets.categoryId, schema.categoryTargets.month], set: target })
      .returning();
    return saved as CategoryTarget;
  }

  /** Takes back the target set in a month, so the one from before it carries on. Nothing changes if that month set none. */
  async resetTarget(month: Month, categoryId: string): Promise<void> {
    await this.repository.categories.requireCategory(categoryId, false);
    await this.db
      .delete(schema.categoryTargets)
      .where(and(eq(schema.categoryTargets.categoryId, categoryId), eq(schema.categoryTargets.month, month)));
  }

  async listSnoozes(): Promise<TargetSnooze[]> {
    return this.db.select().from(schema.targetSnoozes);
  }

  /** Snoozes a category's target in one month, or wakes it again. */
  async snoozeTarget(month: Month, categoryId: string, snoozed: boolean): Promise<void> {
    await this.repository.categories.requireCategory(categoryId, false);
    if (snoozed) {
      await this.db.insert(schema.targetSnoozes).values({ categoryId, month }).onConflictDoNothing();
    } else {
      await this.db
        .delete(schema.targetSnoozes)
        .where(and(eq(schema.targetSnoozes.categoryId, categoryId), eq(schema.targetSnoozes.month, month)));
    }
  }
}
