import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const testApp = perTest(() => createTestApp());

export const fuzzy = (value: string) => ({
  type: 'text',
  field: 'payee',
  operator: 'fuzzy',
  value,
});

export const between = (min: number | null, max: number | null) => ({
  type: 'amount',
  direction: 'outflow',
  min,
  max,
});

export async function seed() {
  const group = await testApp.call.body('POST', '/groups', { name: 'Spending' });
  const category = async (name: string) => {
    const category = await testApp.call.body('POST', '/categories', { groupId: group.id, name });
    return category.id;
  };
  const account = await testApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
  const spend = async (
    ...[payee, amount, date = '2026-12-01']: [payee: string, amount: number, date?: string]
  ) =>
    await testApp.call.body('POST', '/transactions', {
      accountId: account.id,
      date,
      payee,
      amount,
    });
  return {
    groceries: await category('Groceries'),
    snacks: await category('Snacks'),
    rent: await category('Rent'),
    account,
    spend,
  };
}
