import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { Automation } from '#src/automation/automation.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { queryOf } from '#test/support/query-of.ts';
import { inAccount, patch, seeded, spend, testApp } from '#test/support/transfers-fixtures.ts';

describe('transfer rules', () => {
  const atmRule = {
    name: 'Cash',
    query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'atm' }]),
    categoryId: TRANSFER_CATEGORY_ID,
  };

  it('keep an account only for transfers, and check it exists', async () => {
    const rule = await testApp.call.body('POST', '/rules', {
      ...atmRule,
      transferAccountId: seeded.cash,
    });
    expect(rule.transferAccountId).toBe(seeded.cash);
    expect(
      await testApp.call.status('POST', '/rules', { ...atmRule, transferAccountId: 'missing' }),
    ).toBe(404);
    expect(
      await testApp.call.body('POST', '/rules', {
        ...atmRule,
        categoryId: 'income',
        transferAccountId: seeded.cash,
      }),
    ).toHaveProperty('transferAccountId', null);

    expect(await testApp.call.body('PATCH', `/rules/${rule.id}`, { name: 'ATM' })).toHaveProperty(
      'transferAccountId',
      seeded.cash,
    );
    expect(
      await testApp.call.body('PATCH', `/rules/${rule.id}`, { transferAccountId: seeded.savings }),
    ).toHaveProperty('transferAccountId', seeded.savings);
    expect(
      await testApp.call.body('PATCH', `/rules/${rule.id}`, { categoryId: 'income' }),
    ).toHaveProperty('transferAccountId', null);
    expect(
      await testApp.call.body('PATCH', `/rules/${rule.id}`, {
        categoryId: TRANSFER_CATEGORY_ID,
        transferAccountId: seeded.cash,
      }),
    ).toHaveProperty('transferAccountId', seeded.cash);
    expect(
      await testApp.call.status('PATCH', `/rules/${rule.id}`, { transferAccountId: null }),
    ).toBe(400);
    expect(await testApp.call.status('POST', '/rules', atmRule)).toBe(400);
    expect(
      await testApp.call.status('PATCH', '/rules/missing', { transferAccountId: seeded.cash }),
    ).toBe(404);
  });

  it('turn saved and imported transactions into transfers', async () => {
    await testApp.call('POST', '/rules', { ...atmRule, transferAccountId: seeded.cash });
    const saved = await spend({
      accountId: seeded.current,
      amount: -1000,
      extra: { payee: 'ATM Tesco' },
    });
    expect(await testApp.call.body('POST', '/rules/apply')).toHaveProperty('categorised', 1);
    const inAccountResult = await inAccount(seeded.current);
    expect(inAccountResult.find((tx) => tx.id === saved.id)).toMatchObject({
      transferAccountId: seeded.cash,
    });

    const automation = new Automation(testApp.repository);
    const incoming: ImportedTransaction[] = [
      { importId: 'b1', date: '2026-12-12', amount: -2000, payee: 'ATM High St', memo: '' },
      { importId: 'b2', date: '2026-12-12', amount: -900, payee: 'Cafe', memo: '' },
      {
        importId: 'b3',
        date: '2026-12-12',
        amount: -500,
        payee: 'ATM fee',
        memo: '',
        categoryId: 'income',
      },
    ];
    const prepared = await automation.forImportUnlessKnown(seeded.current, incoming);
    expect(prepared.map((tx) => tx.transferAccountId)).toEqual([seeded.cash, null, null]);
    expect(await testApp.repository.imports.importTransactions(seeded.current, prepared)).toBe(3);
    const cashSides = await inAccount(seeded.cash);
    expect(cashSides.map((tx) => tx.amount).toSorted((first, second) => first - second)).toEqual([
      1000, 2000,
    ]);
    const payeeCategoriesResult = await testApp.repository.payees.payeeCategories(['ATM High St']);
    expect(payeeCategoriesResult.has('atm high st')).toBe(false);
  });

  it('let the bank take over a side the app made, when it arrives', async () => {
    const atm = await spend({
      accountId: seeded.current,
      amount: -2000,
      extra: { transferAccountId: seeded.cash, date: '2026-12-11' },
    });
    await spend({
      accountId: seeded.current,
      amount: -2000,
      extra: { transferAccountId: seeded.cash, date: '2026-12-08' },
    });
    await spend({ accountId: seeded.cash, amount: -2000, extra: { payee: 'Lunch' } });
    expect(
      await testApp.repository.imports.importTransactions(seeded.cash, [
        { importId: 'c1', date: '2026-12-12', amount: 2000, payee: 'Deposit', memo: '' },
        { importId: 'c2', date: '2026-12-12', amount: 999, payee: 'Other', memo: '' },
      ]),
    ).toBe(1);
    const inAccountResult = await inAccount(seeded.cash);
    const claimed = inAccountResult.find((tx) => tx.originalPayee === 'Deposit');
    expect(claimed).toMatchObject({
      source: 'bank',
      date: '2026-12-12',
      transferAccountId: seeded.current,
    });
    const updatedInAccountResult = await inAccount(seeded.current);
    expect(updatedInAccountResult.find((tx) => tx.id === atm.id)!.transferAccountId).toBe(
      seeded.cash,
    );
    expect(
      await testApp.repository.imports.importTransactions(seeded.cash, [
        { importId: 'c1', date: '2026-12-12', amount: 2000, payee: 'Deposit', memo: '' },
      ]),
    ).toBe(0);
    await patch(atm.id, { categoryId: null });
    const laterInAccountResult = await inAccount(seeded.cash);
    expect(laterInAccountResult.find((tx) => tx.id === claimed!.id)).toMatchObject({
      categoryId: null,
    });

    await spend({
      accountId: seeded.current,
      amount: -700,
      extra: { transferAccountId: seeded.savings },
    });
    expect(
      await testApp.repository.imports.importTransactions(seeded.savings, [
        { importId: 's1', date: '2026-12-30', amount: 700, payee: 'Late', memo: '' },
      ]),
    ).toBe(1);
  });
});
