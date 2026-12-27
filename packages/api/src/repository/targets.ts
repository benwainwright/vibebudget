import { amountGivenUp, givenUpAfterAdding, required } from '@budget/core';
import type { CategoryTarget, GivenUp, Month, TargetSnooze } from '@budget/core';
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
      .onConflictDoUpdate({
        target: [schema.categoryTargets.categoryId, schema.categoryTargets.month],
        set: target,
      })
      .returning();
    await this.setGivenUp({ month, categoryId, amount: 0 });
    return required(saved);
  }

  public async resetTarget(month: Month, categoryId: string): Promise<void> {
    await this.repository.categories.requireCategory(categoryId, false);
    await this.database
      .delete(schema.categoryTargets)
      .where(
        and(
          eq(schema.categoryTargets.categoryId, categoryId),
          eq(schema.categoryTargets.month, month),
        ),
      );
    await this.setGivenUp({ month, categoryId, amount: 0 });
  }

  public async listSnoozes(): Promise<TargetSnooze[]> {
    return this.database.select().from(schema.targetSnoozes);
  }

  public async listGivenUp(): Promise<GivenUp[]> {
    return this.database.select().from(schema.givenUp);
  }

  public async setGivenUp({ month, categoryId, amount }: GivenUp): Promise<void> {
    await this.repository.categories.requireCategory(categoryId, false);
    if (amount > 0) {
      await this.database
        .insert(schema.givenUp)
        .values({ categoryId, month, amount })
        .onConflictDoUpdate({
          target: [schema.givenUp.categoryId, schema.givenUp.month],
          set: { amount },
        });
    } else {
      await this.database
        .delete(schema.givenUp)
        .where(and(eq(schema.givenUp.categoryId, categoryId), eq(schema.givenUp.month, month)));
    }
  }

  public async giveBackAdded({ month, categoryId, amount }: GivenUp): Promise<void> {
    const givenUp = await this.listGivenUp();
    const targetGivenUp = amountGivenUp({ givenUp, categoryId, month });
    if (targetGivenUp > 0) {
      await this.setGivenUp({
        month,
        categoryId,
        amount: givenUpAfterAdding({ targetGivenUp }, amount),
      });
    }
  }

  public async clearGivenUp(month: Month): Promise<void> {
    await this.database.delete(schema.givenUp).where(eq(schema.givenUp.month, month));
  }

  public async snoozeTarget({
    month,
    categoryId,
    snoozed,
  }: {
    month: Month;
    categoryId: string;
    snoozed: boolean;
  }): Promise<void> {
    await this.repository.categories.requireCategory(categoryId, false);
    if (snoozed) {
      await this.database
        .insert(schema.targetSnoozes)
        .values({ categoryId, month })
        .onConflictDoNothing();
    } else {
      await this.database
        .delete(schema.targetSnoozes)
        .where(
          and(
            eq(schema.targetSnoozes.categoryId, categoryId),
            eq(schema.targetSnoozes.month, month),
          ),
        );
    }
  }
}
