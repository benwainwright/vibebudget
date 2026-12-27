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
    payee: 'Supermarket',
    ...extra,
  });

export const inAccount = async (accountId: string) => {
  const { items } = await testApp.call.body('GET', `/transactions?accountId=${accountId}`);
  return items;
};

export const split = (transactionId: string, splits: Record<string, unknown>[]) =>
  testApp.call('PUT', `/transactions/${transactionId}/splits`, { splits });

export async function category(name: string) {
  const group = await testApp.call.body('POST', '/groups', { name: `${name} group` });
  return (await testApp.call.body('POST', '/categories', { groupId: group.id, name })) as {
    id: string;
    groupId: string;
  };
}

export const add = ({
  accountId,
  date,
  amount,
  payee,
  extra = {},
}: {
  accountId: string;
  date: string;
  amount: number;
  payee: string;
  extra?: Record<string, unknown>;
}) => testApp.call('POST', '/transactions', { accountId, date, amount, payee, ...extra });
