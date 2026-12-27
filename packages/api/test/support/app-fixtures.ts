import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const testApp = perTest(() => createTestApp({ cronSecret: 'cron-secret' }));

export async function seedBudget() {
  const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
  const fun = await testApp.call.body('POST', '/groups', { name: 'Fun' });
  const rent = await testApp.call.body('POST', '/categories', { groupId: bills.id, name: 'Rent' });
  const power = await testApp.call.body('POST', '/categories', {
    groupId: bills.id,
    name: 'Power',
  });
  const games = await testApp.call.body('POST', '/categories', { groupId: fun.id, name: 'Games' });
  const account = await testApp.call.body('POST', '/accounts', {
    name: 'Current',
    type: 'current',
    startingBalance: 300_000,
  });
  return { bills, fun, rent, power, games, account };
}
