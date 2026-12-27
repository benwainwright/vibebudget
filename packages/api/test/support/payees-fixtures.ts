import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const monzoApp = perTest(() => createTestApp());

export const is = (value: string) => ({ type: 'text', field: 'payee', operator: 'is', value });

export async function seed() {
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Spending' });
  const { id: food } = await monzoApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Food',
  });
  const account = await monzoApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
  const spend = (payee: string, date = '2026-12-01') =>
    monzoApp.call('POST', '/transactions', { accountId: account.id, date, payee, amount: -100 });
  return { account: account.id, food, spend };
}
