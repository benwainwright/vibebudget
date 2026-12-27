import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const testApp = perTest(() => createTestApp());

export async function seed() {
  const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
  const fun = await testApp.call.body('POST', '/groups', { name: 'Fun' });
  const category = async (groupId: string, name: string) =>
    await testApp.call.body('POST', '/categories', { groupId, name });
  const rent = await category(bills.id, 'Rent');
  const power = await category(bills.id, 'Power');
  const games = await category(fun.id, 'Games');
  const account = await testApp.call.body('POST', '/accounts', {
    name: 'Current',
    type: 'current',
  });
  return { bills, fun, rent, power, games, account };
}
