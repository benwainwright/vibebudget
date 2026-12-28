import { valueIfKnown } from '@budget/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asked, holiday, link, monzoApp, seeded, sync } from '#test/support/quick-sync-fixtures.ts';
import { databaseOf } from '#test/support/repository.ts';
import { replacePending } from '#test/support/replace-pending.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('how far back a sync looks', () => {
  beforeEach(link);

  it('is a few days for a sync, and five weeks for the daily one', async () => {
    const quick = await asked(sync);
    const daily = await asked(() => monzoApp.cron('sync'));
    const main = Object.keys(quick).find((id) => !id.startsWith('acc_pot_')) as string;
    expect(valueIfKnown(quick, main)).toBe('2026-12-09');
    expect(valueIfKnown(daily, main)).toBe('2026-11-09');
  });

  it('goes back to the oldest payment still pending', async () => {
    const { id } = await holiday();
    const waiting = (accountId: string, date: string) =>
      replacePending({ repository: monzoApp.repository, accountId }, [
        { importId: `old-${date}`, date, amount: -500, payee: 'Hotel', memo: '', categoryId: null },
      ]);
    const database = databaseOf(monzoApp.repository);
    await database.execute(sql`update accounts set created_at = '2026-11-01T00:00:00Z' where pot_of is not null`);
    await waiting(seeded.monzo, '2026-12-05');
    await waiting(id, '2026-12-03');
    const since = await asked(sync);
    expect(since[Object.keys(since).find((account) => !account.startsWith('acc_pot_')) as string]).toBe('2026-12-04');
    expect(
      Object.entries(since)
        .filter(([account]) => account.startsWith('acc_pot_'))
        .map(([, from]) => from),
    ).toContain('2026-12-02');
  });
});
