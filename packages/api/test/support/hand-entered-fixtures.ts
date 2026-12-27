import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const testApp = perTest(() => createTestApp());

export const seeded = perTest(async () => {
  await testApp.repository.bankLinks.createBankLink({
    id: 'link',
    externalId: 'user',
    status: 'linked',
    historyDays: 90,
    accessExpiresAt: '2027-03-14T12:00:00.000Z',
  });
  const bankAccount = await testApp.repository.bankLinks.createLinkedAccount({
    name: 'Current',
    currency: 'GBP',
    bankLinkId: 'link',
    externalId: 'ext',
  });
  const account = await testApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
  const cashAccount = account.id;
  const group = await testApp.call.body('POST', '/groups', { name: 'Everyday' });
  const category = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Food',
  });
  const food = category.id;
  const updatedCategory = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Fun',
  });
  const fun = updatedCategory.id;
  return { bankAccount, cashAccount, food, fun };
});

export const typeIn = (fields: Record<string, unknown>) =>
  testApp.call('POST', '/transactions/by-hand', {
    accountId: seeded.bankAccount,
    date: '2026-12-14',
    amount: -1250,
    payee: 'Pret',
    categoryId: seeded.food,
    ...fields,
  });

export const bankSends = (importId: string, fields: Record<string, unknown> = {}) =>
  testApp.repository.imports.importNew(seeded.bankAccount, [
    {
      importId,
      date: '2026-12-15',
      amount: -1250,
      payee: 'PRET A MANGER',
      memo: 'card',
      ...fields,
    },
  ]);

export const inAccount = async () => {
  const { items } = await testApp.call.body('GET', `/transactions?accountId=${seeded.bankAccount}`);
  return items;
};

export const awaiting = async () => {
  const awaiting = await testApp.call.body('GET', '/transactions/awaiting');
  return awaiting.map((tx) => tx.payee);
};
