import { expect, it } from 'vitest';
import { perTest } from '#test/support/per-test.ts';
import { createTestApp } from '#test/support/test-app.ts';

const testApp = perTest(() => createTestApp());

it('snoozes a target in one month, wakes it again, and keeps it in an export', async () => {
  await testApp.call('POST', '/accounts', {
    name: 'Current',
    type: 'current',
    startingBalance: 200_000,
    startingDate: '2026-12-01',
  });
  const group = await testApp.call.body('POST', '/groups', { name: 'Fun' });
  const { id } = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Eating out',
  });
  await testApp.call('PUT', `/budget/2026-12/categories/${id}/target`, { amount: 5000 });
  const line = async (month: string) => {
    const { groups } = await testApp.call.body('GET', `/budget/${month}`);
    return groups[0]!.categories[0];
  };
  const snooze = (isSnoozed: boolean) =>
    testApp.call('PUT', `/budget/2026-12/categories/${id}/target/snooze`, { snoozed: isSnoozed });

  expect(await snooze(true)).toHaveProperty('status', 200);
  expect(await snooze(true)).toHaveProperty('status', 200);
  expect(await line('2026-12')).toMatchObject({
    target: 0,
    targetSnoozed: true,
    targetRule: { amount: 5000 },
  });
  expect(await line('2027-01')).toMatchObject({ target: 5000, targetSnoozed: false });
  expect(await testApp.call.body('POST', '/budget/auto')).toHaveProperty('assigned', 0);

  const file = await testApp.call.body('GET', '/export');
  expect(file.tables.targetSnoozes).toEqual([{ categoryId: id, month: '2026-12' }]);

  expect(await snooze(false)).toHaveProperty('status', 200);
  expect(await line('2026-12')).toMatchObject({ target: 5000, targetSnoozed: false });
  expect(await testApp.call.body('POST', '/budget/auto')).toHaveProperty('assigned', 5000);

  expect(
    await testApp.call.status('PUT', '/budget/2026-12/categories/nope/target/snooze', {
      snoozed: true,
    }),
  ).toBe(404);
});
