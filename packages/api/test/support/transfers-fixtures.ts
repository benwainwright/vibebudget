import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const testApp = perTest(() => createTestApp());

const account = async ({
  name,
  type,
  onBudget = true,
}: {
  name: string;
  type: string;
  onBudget?: boolean;
}) => {
  const { id } = await testApp.call.body('POST', '/accounts', {
    name,
    type,
    onBudget,
    startingBalance: 0,
  });
  return id;
};

export const seeded = perTest(async () => {
  const current = await account({ name: 'Current', type: 'current' });
  const cash = await account({ name: 'Cash', type: 'cash' });
  const savings = await account({ name: 'Savings', type: 'savings', onBudget: false });
  return { current, cash, savings };
});

export const spend = async ({
  accountId,
  amount,
  extra = {},
}: {
  accountId: string;
  amount: number;
  extra?: Record<string, unknown>;
}) =>
  await testApp.call.body('POST', '/transactions', {
    accountId,
    date: '2026-12-10',
    amount,
    payee: 'ATM',
    ...extra,
  });

export const inAccount = async (accountId: string) => {
  const { items } = await testApp.call.body('GET', `/transactions?accountId=${accountId}`);
  return items;
};

export const patch = (id: string, changes: Record<string, unknown>) =>
  testApp.call('PATCH', `/transactions/${id}`, changes);
