import { INCOME_CATEGORY_ID } from '@budget/core';
import { expect } from 'vitest';
import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const monzoApp = perTest(() => createTestApp({ cronSecret: 'cron-secret' }));

export async function balances() {
  const accounts = (await monzoApp.call.body('GET', '/accounts')) as {
    name: string;
    balance: number;
    pot: unknown;
  }[];
  return Object.fromEntries(
    accounts.map((account) => [account.pot === null ? 'main' : account.name, account.balance]),
  );
}

export async function potBalances() {
  const response = await monzoApp.monzoMock.request('/pots', {
    headers: { authorization: `Bearer ${await token()}` },
  });
  const { pots } = (await response.json()) as { pots: { name: string; balance: number }[] };
  return Object.fromEntries(pots.map((pot) => [pot.name, pot.balance]));
}

export async function token(): Promise<string> {
  const { EncryptedTokenStore } = await import('#src/token-store.ts');
  const linkedAccountsResult = await monzoApp.repository.bankLinks.linkedAccounts();
  const [link] = linkedAccountsResult.map((account) => account.bankLinkId);
  return (
    (await new EncryptedTokenStore(monzoApp.repository.bankLinks, 'auth-secret').load(
      link as string,
    )) as { accessToken: string }
  ).accessToken;
}

export async function setUpBudget() {
  const { items } = await monzoApp.call.body('GET', '/transactions');
  const payroll = items.find((transaction) => transaction.payee === 'ACME Payroll');
  await monzoApp.call('PATCH', `/transactions/${payroll!.id}`, { categoryId: INCOME_CATEGORY_ID });
  const bills = await monzoApp.call.body('POST', '/groups', { name: 'Bills' });
  await monzoApp.call('PATCH', `/groups/${bills.id}`, { potId: 'pot_mock_bills' });
  const fun = await monzoApp.call.body('POST', '/groups', { name: 'Fun' });
  const rent = await monzoApp.call.body('POST', '/categories', { groupId: bills.id, name: 'Rent' });
  const holiday = await monzoApp.call.body('POST', '/categories', {
    groupId: fun.id,
    name: 'Holiday',
  });
  const games = await monzoApp.call.body('POST', '/categories', { groupId: fun.id, name: 'Games' });
  await monzoApp.call('PATCH', `/categories/${holiday.id}`, { potId: 'pot_mock_holiday' });
  for (const [month, category, amount] of [
    ['2026-12', rent.id, 50_000],
    ['2026-12', holiday.id, 20_000],
    ['2026-12', games.id, 1000],
    ['2027-01', rent.id, 30_000],
  ] as const) {
    expect(
      await monzoApp.call.status('PUT', `/budget/${month}/categories/${category}`, { amount }),
    ).toBe(200);
  }
  return { rent, holiday };
}
