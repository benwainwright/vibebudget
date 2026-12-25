import { afterEach, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;

afterEach(async () => {
  await t?.close();
});

it('snoozes a target in one month, wakes it again, and keeps it in an export', async () => {
  t = await createTestApp();
  await t.call('POST', '/accounts', { name: 'Current', type: 'current', startingBalance: 200000, startingDate: '2026-12-01' });
  const group = (await t.call('POST', '/groups', { name: 'Fun' })).body;
  const { id } = (await t.call('POST', '/categories', { groupId: group.id, name: 'Eating out' })).body;
  await t.call('PUT', `/budget/2026-12/categories/${String(id)}/target`, { amount: 5000 });
  const line = async (month: string) => (await t.call('GET', `/budget/${month}`)).body.groups[0].categories[0];
  const snooze = (snoozed: boolean) => t.call('PUT', `/budget/2026-12/categories/${String(id)}/target/snooze`, { snoozed });

  // Twice is the same as once.
  expect((await snooze(true)).status).toBe(200);
  expect((await snooze(true)).status).toBe(200);
  expect(await line('2026-12')).toMatchObject({ target: 0, targetSnoozed: true, targetRule: { amount: 5000 } });
  expect(await line('2027-01')).toMatchObject({ target: 5000, targetSnoozed: false });
  expect((await t.call('POST', '/budget/auto')).body.assigned).toBe(0);

  const file = (await t.call('GET', '/export')).body;
  expect(file.tables.targetSnoozes).toEqual([{ categoryId: id, month: '2026-12' }]);

  expect((await snooze(false)).status).toBe(200);
  expect(await line('2026-12')).toMatchObject({ target: 5000, targetSnoozed: false });
  expect((await t.call('POST', '/budget/auto')).body.assigned).toBe(5000);

  expect((await t.call('PUT', '/budget/2026-12/categories/nope/target/snooze', { snoozed: true })).status).toBe(404);
});
