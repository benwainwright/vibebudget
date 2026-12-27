import { expect, vi } from 'vitest';
import { MonzoClient } from '#src/monzo/client.ts';
import { captureLog } from './captured-log.ts';
import { linkMonzo } from './link-monzo.ts';
import { NOW } from './now.ts';
import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const MINUTE = 60_000;

export const monzoApp = perTest(() => createTestApp({ cronSecret: 'cron' }));

export const seeded = perTest(() => ({ time: NOW.getTime(), logs: captureLog(), monzo: '' }));

export async function link(): Promise<void> {
  seeded.monzo = await linkMonzo(monzoApp);
}

export const sync = async () =>
  (await monzoApp.call.body('POST', `/accounts/${seeded.monzo}/sync`)) as { imported: number };

export const holiday = async () =>
  ((await monzoApp.call.body('GET', '/accounts')) as { id: string; name: string }[]).find(
    (first) => first.name === 'Holiday',
  )!;

export async function asked(work: () => unknown): Promise<Record<string, string>> {
  const transactions = vi.spyOn(MonzoClient.prototype, 'transactions');
  await work();
  const since = Object.fromEntries(
    transactions.mock.calls.map(([{ accountId, since: from }]) => [accountId, from.slice(0, 10)]),
  );
  expect(Object.keys(since)).toHaveLength(transactions.mock.calls.length);
  transactions.mockRestore();
  return since;
}
