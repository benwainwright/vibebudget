import { MS_PER_DAY, MS_PER_MINUTE } from '@budget/core';
import { eq, lt, sql } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import type { Database } from '#src/db/client.ts';

const { receivedChanges } = schema;

const KEEP_DAYS = 90;
const GIVE_UP_MINUTES = 5;

export interface Answer {
  status: number;
  answer: string;
}

const before = (now: Date, milliseconds: number) =>
  new Date(now.getTime() - milliseconds).toISOString();

export class ReceivedChangesStore {
  public constructor(private readonly database: Database) {}

  public async isNew(key: string, now: Date): Promise<boolean> {
    await this.database
      .delete(receivedChanges)
      .where(lt(receivedChanges.receivedAt, before(now, KEEP_DAYS * MS_PER_DAY)));
    const receivedAt = now.toISOString();
    const claimed = await this.database
      .insert(receivedChanges)
      .values({ key, receivedAt })
      .onConflictDoUpdate({
        target: receivedChanges.key,
        set: { receivedAt },
        setWhere: sql`${receivedChanges.status} is null and ${receivedChanges.receivedAt} < ${before(now, GIVE_UP_MINUTES * MS_PER_MINUTE)}`,
      })
      .returning({ key: receivedChanges.key });
    return claimed.length > 0;
  }

  public async answerTo(key: string): Promise<Answer | null> {
    const [row] = await this.database
      .select()
      .from(receivedChanges)
      .where(eq(receivedChanges.key, key));
    return typeof row?.status === 'number' && row.answer !== null
      ? { status: row.status, answer: row.answer }
      : null;
  }

  public async answered(key: string, answer: Answer): Promise<void> {
    await this.database.update(receivedChanges).set(answer).where(eq(receivedChanges.key, key));
  }

  public async forget(key: string): Promise<void> {
    await this.database.delete(receivedChanges).where(eq(receivedChanges.key, key));
  }
}
