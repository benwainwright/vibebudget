import { describe, expect, it } from 'vitest';
import { queryOf } from '#test/support/query-of.ts';
import { testApp } from '#test/support/splits-fixtures.ts';

describe('scheduled payments', () => {
  it('stores one-offs with a date, amounts and salary, and works out when each is due', async () => {
    const tax = await testApp.call('POST', '/recurring', {
      name: 'Car tax',
      frequency: 'once',
      anchorDate: '2027-03-01',
      amount: -19_000,
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'DVLA' }]),
    });
    expect(tax.body).toMatchObject({
      frequency: 'once',
      anchorDate: '2027-03-01',
      amount: -19_000,
      isSalary: false,
      nextDue: '2027-03-01',
    });
    expect(
      await testApp.call.status('POST', '/recurring', {
        name: 'x',
        frequency: 'once',
        query: queryOf([{ type: 'account', accountId: 'a' }]),
      }),
    ).toBe(400);

    const pay = await testApp.call.body('POST', '/recurring', {
      name: 'Salary',
      frequency: 'monthly',
      anchorDate: '2026-11-28',
      amount: 300_000,
      isSalary: true,
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'ACME' }]),
    });
    expect(pay).toMatchObject({ isSalary: true, nextDue: '2026-11-28' });
    const edited = await testApp.call.body('PATCH', `/recurring/${pay.id}`, {
      anchorDate: '2026-12-28',
    });
    expect(edited.nextDue).toBe('2026-12-28');
  });
});
