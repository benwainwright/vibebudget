import * as schema from '../db/schema.ts';
import { desc, notInArray, eq } from 'drizzle-orm';
import type { Database } from '../db/client.ts';

/** What auto budget did, and why. */
export class AutoBudgetRunsStore {
  constructor(private readonly db: Database) {}

  /** Notes that auto budget has started, keeping only the most recent runs. */
  async startAutoBudgetRun(run: { id: string; trigger: unknown; startedAt: string }, keep: number): Promise<void> {
    await this.db.insert(schema.autoBudgetRuns).values(run);
    const kept = this.db
      .select({ id: schema.autoBudgetRuns.id })
      .from(schema.autoBudgetRuns)
      .orderBy(desc(schema.autoBudgetRuns.startedAt), desc(schema.autoBudgetRuns.id))
      .limit(keep);
    await this.db.delete(schema.autoBudgetRuns).where(notInArray(schema.autoBudgetRuns.id, kept));
  }

  /** Notes that a run of auto budget has finished: what it did, or what went wrong. */
  async finishAutoBudgetRun(id: string, finish: { finishedAt: string; outcome: unknown; error: string | null }): Promise<void> {
    await this.db.update(schema.autoBudgetRuns).set(finish).where(eq(schema.autoBudgetRuns.id, id));
  }

  /** The most recent runs of auto budget, newest first. */
  async recentAutoBudgetRuns(limit: number) {
    return this.db
      .select()
      .from(schema.autoBudgetRuns)
      .orderBy(desc(schema.autoBudgetRuns.startedAt), desc(schema.autoBudgetRuns.id))
      .limit(limit);
  }
}
