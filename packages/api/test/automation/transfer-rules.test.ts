import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'bun:test';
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
    const rule = await testApp.call.body('POST', '/rules', { ...atmRule, transferAccountId: seeded.cash });
    expect(rule.transferAccountId).toBe(seeded.cash);
    expect(await testApp.call.status('POST', '/rules', { ...atmRule, transferAccountId: 'missing' })).toBe(404);
    expect(await testApp.call.body('POST', '/rules', { ...atmRule, categoryId: 'income', transferAccountId: seeded.cash })).toHaveProperty(
      'transferAccountId',
      null,
    );

    expect(await testApp.call.body('PATCH', `/rules/${rule.id}`, { name: 'ATM' })).toHaveProperty('transferAccountId', seeded.cash);
    expect(await testApp.call.body('PATCH', `/rules/${rule.id}`, { transferAccountId: seeded.savings })).toHaveProperty(
      'transferAccountId',
      seeded.savings,
    );
    expect(await testApp.call.body('PATCH', `/rules/${rule.id}`, { categoryId: 'income' })).toHaveProperty('transferAccountId', null);
    expect(
      await testApp.call.body('PATCH', `/rules/${rule.id}`, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash }),
    ).toHaveProperty('transferAccountId', seeded.cash);
    expect(await testApp.call.status('PATCH', `/rules/${rule.id}`, { transferAccountId: null })).toBe(400);
    expect(await testApp.call.status('POST', '/rules', atmRule)).toBe(400);
    expect(await testApp.call.status('PATCH', '/rules/missing', { transferAccountId: seeded.cash })).toBe(404);
  });

  it('turn saved and imported transactions into transfers', async () => {
    await testApp.call('POST', '/rules', { ...atmRule, transferAccountId: seeded.cash });
    const saved = await spend({ accountId: seeded.current, amount: -1000, extra: { payee: 'ATM Tesco' } });
    expect(await testApp.call.body('POST', '/rules/apply')).toHaveProperty('categorised', 1);
    const inAccountResult = await inAccount(seeded.current);
    expect(inAccountResult.find((tx) => tx.id === saved.id)).toMatchObject({ transferAccountId: seeded.cash });

    const automation = new Automation(testApp.repository);
    const incoming: ImportedTransaction[] = [
      { importId: 'b1', date: '2026-12-12', amount: -2000, payee: 'ATM High St', memo: '' },
      { importId: 'b2', date: '2026-12-12', amount: -900, payee: 'Cafe', memo: '' },
      { importId: 'b3', date: '2026-12-12', amount: -500, payee: 'ATM fee', memo: '', categoryId: 'income' },
    ];
    const prepared = await automation.prepareForImportUnlessKnown(seeded.current, incoming);
    expect(prepared.map((tx) => tx.transferAccountId)).toEqual([seeded.cash, null, null]);
    expect(await testApp.repository.imports.importTransactions(seeded.current, prepared)).toBe(3);
    const cashSides = await inAccount(seeded.cash);
    expect(cashSides.map((tx) => tx.amount).toSorted((first, second) => first - second)).toEqual([1000, 2000]);
    const payeeCategoriesResult = await testApp.repository.payees.findPayeeCategories(['ATM High St']);
    expect(payeeCategoriesResult.has('atm high st')).toBe(false);
  });

  it('link transfers to schedules and set their memos, but leave their payee and category', async () => {
    const extra = { transferAccountId: seeded.savings };
    const saving = await spend({ accountId: seeded.current, amount: -1000, extra: { ...extra, payee: 'Rainy day' } });
    const other = await spend({ accountId: seeded.current, amount: -2000, extra: { ...extra, payee: 'Holiday' } });
    const { id: weekly } = await testApp.call.body('POST', '/recurring', {
      name: 'Weekly saving',
      frequency: 'weekly',
      amount: -1000,
      anchorDate: '2026-12-01',
      query: 'payee ~ rainy and direction = out',
    });
    await testApp.call('POST', '/rules', { name: 'Rename', query: 'payee ~ rainy', payee: 'Savings' });
    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
    await testApp.repository.schedules.unlinkRecurring(weekly);
    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 0, linked: 1, renamed: 0, memos: 0 });
    await testApp.call('POST', '/rules', { name: 'Note', query: 'payee ~ holiday', memo: 'Spain' });
    expect(await testApp.call.body('POST', '/rules/apply')).toHaveProperty('memos', 2);
    const rows = await inAccount(seeded.current);
    expect(rows.find((tx) => tx.id === saving.id)).toMatchObject({ recurringId: weekly, categoryId: TRANSFER_CATEGORY_ID, memo: '' });
    expect(rows.find((tx) => tx.id === other.id)).toMatchObject({ recurringId: null, memo: 'Spain', transferAccountId: seeded.savings });
  });

  it('change other transactions in the same go, and pair two that move the same money', async () => {
    await testApp.call('POST', '/rules', { ...atmRule, transferAccountId: seeded.cash });
    await testApp.call('POST', '/rules', {
      name: 'Paid in',
      query: 'payee ~ deposit',
      categoryId: 'transfer',
      transferAccountId: seeded.current,
    });
    await testApp.call('POST', '/rules', {
      name: 'Shops',
      query: 'payee ~ shop',
      categoryId: 'income',
      payee: 'Corner Shop',
      memo: 'Food',
    });
    const first = await spend({ accountId: seeded.current, amount: -100, extra: { payee: 'SHOP 1', date: '2026-12-12' } });
    const taken = await spend({ accountId: seeded.current, amount: -2000, extra: { payee: 'ATM', date: '2026-12-11' } });
    const paidIn = await spend({ accountId: seeded.cash, amount: 2000, extra: { payee: 'Deposit', date: '2026-12-10' } });
    const last = await spend({ accountId: seeded.current, amount: -300, extra: { payee: 'SHOP 2', date: '2026-12-09' } });
    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 4, linked: 0, renamed: 2, memos: 2 });
    const current = await inAccount(seeded.current);
    for (const [{ id }, bankPayee] of [[first, 'SHOP 1'] as const, [last, 'SHOP 2'] as const]) {
      expect(current.find((tx) => tx.id === id)).toMatchObject({ payee: 'Corner Shop', bankPayee, memo: 'Food', categoryId: 'income' });
    }
    expect(current.find((tx) => tx.id === taken.id)).toMatchObject({ transferAccountId: seeded.cash });
    const cash = await inAccount(seeded.cash);
    expect(cash.map((tx) => tx.id)).toEqual([paidIn.id]);
    expect(cash[0]).toMatchObject({ transferAccountId: seeded.current });
  });

  it('let the bank take over a side the app made, when it arrives', async () => {
    const atm = await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash, date: '2026-12-11' } });
    await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash, date: '2026-12-08' } });
    await spend({ accountId: seeded.cash, amount: -2000, extra: { payee: 'Lunch' } });
    expect(
      await testApp.repository.imports.importTransactions(seeded.cash, [
        { importId: 'c1', date: '2026-12-12', amount: 2000, payee: 'Deposit', memo: '' },
        { importId: 'c2', date: '2026-12-12', amount: 999, payee: 'Other', memo: '' },
      ]),
    ).toBe(1);
    const inAccountResult = await inAccount(seeded.cash);
    const claimed = inAccountResult.find((tx) => tx.originalPayee === 'Deposit');
    expect(claimed).toMatchObject({ source: 'bank', date: '2026-12-12', transferAccountId: seeded.current });
    const updatedInAccountResult = await inAccount(seeded.current);
    expect(updatedInAccountResult.find((tx) => tx.id === atm.id)!.transferAccountId).toBe(seeded.cash);
    expect(
      await testApp.repository.imports.importTransactions(seeded.cash, [
        { importId: 'c1', date: '2026-12-12', amount: 2000, payee: 'Deposit', memo: '' },
      ]),
    ).toBe(0);
    await patch(atm.id, { categoryId: null });
    const laterInAccountResult = await inAccount(seeded.cash);
    expect(laterInAccountResult.find((tx) => tx.id === claimed!.id)).toMatchObject({ categoryId: null });

    await spend({ accountId: seeded.current, amount: -700, extra: { transferAccountId: seeded.savings } });
    expect(
      await testApp.repository.imports.importTransactions(seeded.savings, [
        { importId: 's1', date: '2026-12-30', amount: 700, payee: 'Late', memo: '' },
      ]),
    ).toBe(1);
  });
});
