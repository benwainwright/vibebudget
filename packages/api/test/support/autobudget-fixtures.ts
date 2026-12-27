import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const testApp = perTest(() => createTestApp({ cronSecret: 'cron-secret' }));

export const assigned = async (month: string) => {
  const { groups } = await testApp.call.body('GET', `/budget/${month}`);
  return Object.fromEntries(
    groups.flatMap((group) =>
      group.categories.map((category) => [category.name, category.assigned]),
    ),
  );
};

export const pay = (amount: string) =>
  testApp.monzoMock.request('/mock/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ amount, name: 'ACME Payroll', date: '2026-12-14' }),
  });

export const cron = () =>
  testApp.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } });

export const runs = async () => await testApp.call.body('GET', '/budget/auto/runs');
