import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { fuzzy, seed, testApp } from '#test/support/automation-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';

describe('bank imports', () => {
  it('categorises and links imported transactions, with rules ahead of payee history', async () => {
    const { groceries, rent } = await seed();
    await testApp.call('POST', '/rules', {
      name: 'Grocer',
      query: queryOf([fuzzy('grocer')]),
      categoryId: groceries,
    });
    const series = await testApp.call.body('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      anchorDate: '2026-12-01',
      categoryId: rent,
      query: queryOf([fuzzy('landlord')]),
    });
    const salary = await testApp.call.body('POST', '/recurring', {
      name: 'Salary',
      frequency: 'monthly',
      anchorDate: '2026-11-28',
      query: queryOf([fuzzy('acme payroll')]),
    });
    const [cash] = await testApp.call.body('GET', '/accounts');
    await testApp.call('POST', '/transactions', {
      accountId: cash!.id,
      date: '2026-11-01',
      payee: 'Grocer & Co',
      amount: -1,
      categoryId: rent,
    });

    const started = await testApp.call('POST', '/bank/links', {
      redirectOrigin: 'http://localhost:5173',
    });
    const auth = new URL(started.body.link);
    const { headers } = await testApp.monzoMock.request(`${auth.pathname}${auth.search}`);
    const callback = new URL(headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');
    await testApp.call('POST', `/bank/links/${reference}/complete`, { code });
    const { accountIds } = await testApp.call.body('POST', `/bank/links/${reference}/complete`, {
      code,
    });

    const { items: imported } = await testApp.call.body(
      'GET',
      `/transactions?accountId=${String(accountIds[0])}`,
    );
    const find = (payee: string) => imported.find((tx) => tx.payee === payee);
    expect(find('Grocer & Co')).toMatchObject({ categoryId: groceries, recurringId: null });
    expect(find('Landlord Ltd')).toMatchObject({ categoryId: rent, recurringId: series.id });
    expect(find('ACME Payroll')).toMatchObject({ categoryId: null, recurringId: salary.id });
    expect(find('Starting balance')).toMatchObject({
      categoryId: INCOME_CATEGORY_ID,
      recurringId: null,
    });
  });
});
