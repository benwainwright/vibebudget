import type { AutoBudgetOutcome, AutoBudgetTrigger } from '#src/auto-budget/types.ts';
import * as schema from '#src/db/schema.ts';
import { desc, notInArray, eq, isNotNull } from 'drizzle-orm';
import type { Database } from '#src/db/client.ts';

export class AutoBudgetRunsStore {
  public constructor(private readonly database: Database) {}

  public async startAutoBudgetRun(
    run: { id: string; trigger: AutoBudgetTrigger; startedAt: string },
    keep: number,
  ): Promise<void> {
    await this.database.insert(schema.autoBudgetRuns).values(run);
    const kept = this.database
      .select({ id: schema.autoBudgetRuns.id })
      .from(schema.autoBudgetRuns)
      .orderBy(desc(schema.autoBudgetRuns.startedAt), desc(schema.autoBudgetRuns.id))
      .limit(keep);
    await this.database
      .delete(schema.autoBudgetRuns)
      .where(notInArray(schema.autoBudgetRuns.id, kept));
  }

  public async finishAutoBudgetRun(
    id: string,
    finish: { finishedAt: string; outcome: AutoBudgetOutcome | null; error: string | null },
  ): Promise<void> {
    await this.database
      .update(schema.autoBudgetRuns)
      .set(finish)
      .where(eq(schema.autoBudgetRuns.id, id));
  }

  public async lastCompletedRunStart(): Promise<string | null> {
    const [last] = await this.database
      .select({ startedAt: schema.autoBudgetRuns.startedAt })
      .from(schema.autoBudgetRuns)
      .where(isNotNull(schema.autoBudgetRuns.outcome))
      .orderBy(desc(schema.autoBudgetRuns.startedAt))
      .limit(1);
    return last?.startedAt ?? null;
  }

  public async recentAutoBudgetRuns(limit: number) {
    return this.database
      .select()
      .from(schema.autoBudgetRuns)
      .orderBy(desc(schema.autoBudgetRuns.startedAt), desc(schema.autoBudgetRuns.id))
      .limit(limit);
  }
}
