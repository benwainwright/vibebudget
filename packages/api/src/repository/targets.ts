import { required } from '@budget/core';
import type { CategoryTarget, Month, TargetSnooze } from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { and, eq } from 'drizzle-orm';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

interface SetTargetInput {
  month: Month;
  categoryId: string;
  target: Omit<CategoryTarget, 'categoryId' | 'month'>;
}

export class TargetsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async listTargets(): Promise<CategoryTarget[]> {
    return this.database.select().from(schema.categoryTargets);
  }

  public async setTarget({ month, categoryId, target }: SetTargetInput): Promise<CategoryTarget> {
    await this.repository.categories.requireCategory(categoryId, false);
    const [saved] = await this.database
      .insert(schema.categoryTargets)
      .values({ ...target, categoryId, month })
      .onConflictDoUpdate({ target: [schema.categoryTargets.categoryId, schema.categoryTargets.month], set: target })
      .returning();
    return required(saved);
  }

  public async resetTarget(month: Month, categoryId: string): Promise<void> {
    await this.repository.categories.requireCategory(categoryId, false);
    await this.database
      .delete(schema.categoryTargets)
      .where(and(eq(schema.categoryTargets.categoryId, categoryId), eq(schema.categoryTargets.month, month)));
  }

  public async listSnoozes(): Promise<TargetSnooze[]> {
    return this.database.select().from(schema.targetSnoozes);
  }

  public async snoozeTarget({ month, categoryId, snoozed }: { month: Month; categoryId: string; snoozed: boolean }): Promise<void> {
    await this.repository.categories.requireCategory(categoryId, false);
    if (snoozed) {
      await this.database.insert(schema.targetSnoozes).values({ categoryId, month }).onConflictDoNothing();
    } else {
      await this.database
        .delete(schema.targetSnoozes)
        .where(and(eq(schema.targetSnoozes.categoryId, categoryId), eq(schema.targetSnoozes.month, month)));
    }
  }
}
