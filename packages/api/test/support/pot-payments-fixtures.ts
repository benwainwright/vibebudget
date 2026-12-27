import { sql } from 'drizzle-orm';
import type { MonzoTransaction } from '#src/monzo/types.ts';
import { linkMonzo } from './link-monzo.ts';
import { NOW } from './now.ts';
import { perTest } from './per-test.ts';
import { databaseOf } from './repository.ts';
import { createTestApp } from './test-app.ts';

export const monzoApp = perTest(() => createTestApp({ cronSecret: 'cron-secret' }));

export const seeded = perTest(async () => {
  const monzo = await linkMonzo(monzoApp);
  const database = databaseOf(monzoApp.repository);
  await database.execute(
    sql`update accounts set created_at = ${NOW.toISOString()} where pot_of is not null`,
  );
  at('2026-12-14T13:00:00Z');
  return { monzo };
});

export const clock = { paidAt: '' };

export const at = (time: string) => {
  clock.paidAt = time;
  monzoApp.setNow(new Date(Date.parse(time) + 60_000));
};

export const sync = async () => await monzoApp.call.body('POST', `/accounts/${seeded.monzo}/sync`);

export const accounts = async () =>
  (await monzoApp.call.body('GET', '/accounts')) as {
    id: string;
    name: string;
    balance: number;
    bankBalance: number;
    pot: unknown;
  }[];

export const payment = (id: string, changes: Partial<MonzoTransaction>): MonzoTransaction => ({
  id,
  created: '2026-12-13T09:00:00Z',
  settled: '2026-12-13T09:00:00Z',
  amount: -100,
  currency: 'GBP',
  description: id.toUpperCase(),
  scheme: 'mastercard',
  ...changes,
});
