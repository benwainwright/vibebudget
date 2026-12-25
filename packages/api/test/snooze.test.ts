import { afterEach, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;

afterEach(async () => {
  await testApp?.close();
});

it('snoozes a target in one month, wakes it again, and keeps it in an export', async () => {
  testApp = await createTestApp();
  await testApp.call('POST', '/accounts', { name: 'Current', type: 'current', startingBalance: 200_000, startingDate: '2026-12-01' });
  const group = (await testApp.call('POST', '/groups', { name: 'Fun' })).body;
  const { id } = (await testApp.call('POST', '/categories', { groupId: group.id, name: 'Eating out' })).body;
  await testApp.call('PUT', `/budget/2026-12/categories/${String(id)}/target`, { amount: 5000 });
  const line = async (month: string) => (await testApp.call('GET', `/budget/${month}`)).body.groups[0].categories[0];
  const snooze = (isSnoozed: boolean) =>
    testApp.call('PUT', `/budget/2026-12/categories/${String(id)}/target/snooze`, { snoozed: isSnoozed });

  expect((await snooze(true)).status).toBe(200);
  expect((await snooze(true)).status).toBe(200);
  expect(await line('2026-12')).toMatchObject({ target: 0, targetSnoozed: true, targetRule: { amount: 5000 } });
  expect(await line('2027-01')).toMatchObject({ target: 5000, targetSnoozed: false });
  expect((await testApp.call('POST', '/budget/auto')).body.assigned).toBe(0);

  const file = (await testApp.call('GET', '/export')).body;
  expect(file.tables.targetSnoozes).toEqual([{ categoryId: id, month: '2026-12' }]);

  expect((await snooze(false)).status).toBe(200);
  expect(await line('2026-12')).toMatchObject({ target: 5000, targetSnoozed: false });
  expect((await testApp.call('POST', '/budget/auto')).body.assigned).toBe(5000);

  expect((await testApp.call('PUT', '/budget/2026-12/categories/nope/target/snooze', { snoozed: true })).status).toBe(404);
});
