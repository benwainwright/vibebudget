import { SPLIT_CATEGORY_ID } from '@budget/core';
import { describe, expect, it, vi } from 'bun:test';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { inAccount, seeded, testApp, typeIn, awaiting } from '#test/support/hand-entered-fixtures.ts';
import { replacePending } from '#test/support/replace-pending.ts';

const payment = (fields: Partial<ImportedTransaction> = {}): ImportedTransaction => ({
  importId: 'p1',
  date: '2026-12-15',
  amount: -1250,
  payee: 'PRET',
  memo: 'card',
  ...fields,
});

const waits = (...payments: ImportedTransaction[]) =>
  replacePending({ repository: testApp.repository, accountId: seeded.bankAccount }, payments);

const settles = (fields: Partial<ImportedTransaction> = {}) => testApp.repository.imports.importNew(seeded.bankAccount, [payment(fields)]);

const only = async () => {
  const items = await inAccount();
  expect(items).toHaveLength(1);
  return items[0]!;
};

const change = (id: string, fields: Record<string, unknown>) => testApp.call('PATCH', `/transactions/${id}`, fields);

const inCash = async () => {
  const { items } = await testApp.call.body('GET', `/transactions?accountId=${seeded.cashAccount}`);
  return items;
};

const weeklyLunch = async () =>
  testApp.call.body('POST', '/recurring', {
    name: 'Lunch',
    frequency: 'weekly',
    categoryId: seeded.fun,
    query: 'payee ~ manger',
    amount: -1250,
    anchorDate: '2026-12-15',
  });

describe('news of a pending payment', () => {
  it('changes its amount, and its date once it settles', async () => {
    await waits(payment());
    const { id } = await only();
    await waits(payment({ amount: -1400 }));
    expect(await only()).toMatchObject({ id, amount: -1400, date: '2026-12-15', pending: true });
    expect(await settles({ amount: -1500, date: '2026-12-16' })).toEqual([]);
    const settled = await only();
    expect(settled).toMatchObject({ id, amount: -1500, date: '2026-12-16' });
    expect(settled).not.toHaveProperty('pending');
    await settles({ amount: -1600 });
    expect(await only()).toHaveProperty('amount', -1500);
  });

  it('gives a split’s first part the difference, or undoes the split when it can’t', async () => {
    await waits(payment());
    const { id } = await only();
    await testApp.call('PUT', `/transactions/${id}/splits`, {
      splits: [
        { amount: -1000, categoryId: seeded.food },
        { amount: -250, categoryId: seeded.fun },
      ],
    });
    await waits(payment({ amount: -1300 }));
    expect(await only()).toMatchObject({
      amount: -1300,
      pending: true,
      categoryId: SPLIT_CATEGORY_ID,
      splits: [{ amount: -1050 }, { amount: -250 }],
    });
    await settles({ amount: -1300 });
    expect(await only()).toMatchObject({ splits: [{ amount: -1050 }, { amount: -250 }] });
    await waits(payment({ importId: 'p2' }));
    const items = await inAccount();
    const second = items.find((item) => item.pending === true)!;
    await testApp.call('PUT', `/transactions/${second.id}/splits`, {
      splits: [
        { amount: -1000, categoryId: seeded.food },
        { amount: -250, categoryId: seeded.fun },
      ],
    });
    await settles({ importId: 'p2', amount: -100 });
    expect(await testApp.repository.transactions.getTransaction(second.id)).toMatchObject({ amount: -100, categoryId: null, splits: [] });
  });

  it('moves a transfer’s other side with it', async () => {
    await waits(payment());
    const { id } = await only();
    await change(id, { categoryId: 'transfer', transferAccountId: seeded.cashAccount });
    await settles({ amount: -2100 });
    expect(await only()).toMatchObject({ amount: -2100, transferAccountId: seeded.cashAccount });
    expect(await inCash()).toEqual<unknown>([expect.objectContaining({ amount: 2100, date: '2026-12-15' })]);
  });

  it('does nothing when nothing has changed', async () => {
    await waits(payment());
    const before = await only();
    await waits(payment());
    expect(await only()).toEqual(before);
  });
});

describe('a pending payment the bank renames', () => {
  it('takes the new name, memo and the category its rules give', async () => {
    await testApp.call('POST', '/rules', { name: 'Pret', query: 'payee ~ manger', categoryId: seeded.food });
    await waits(payment());
    expect(await only()).toMatchObject({ payee: 'PRET', categoryId: null });
    await waits(payment({ payee: 'Pret A Manger', memo: 'lunch', categoryId: seeded.food }));
    expect(await only()).toMatchObject({ payee: 'Pret A Manger', memo: 'lunch', categoryId: seeded.food, pending: true });
  });

  it('keeps the name, memo and category you gave it, but joins its schedule', async () => {
    const lunch = await weeklyLunch();
    await waits(payment());
    const { id } = await only();
    await change(id, { payee: 'Lunch', memo: 'With Sam', categoryId: seeded.food });
    await waits(payment({ payee: 'Pret A Manger', categoryId: seeded.fun, recurringId: lunch.id }));
    expect(await only()).toMatchObject({ payee: 'Lunch', memo: 'With Sam', categoryId: seeded.food, recurringId: lunch.id });
  });

  it('is split as its schedule plans, once the new name shows which that is', async () => {
    const lunch = await weeklyLunch();
    await testApp.call('PUT', `/recurring/${lunch.id}/changes/2026-12-15`, {
      date: '2026-12-15',
      amount: -1250,
      splits: [
        { categoryId: seeded.food, amount: -1000 },
        { categoryId: seeded.fun, amount: -250 },
      ],
    });
    await waits(payment());
    await waits(payment({ payee: 'Pret A Manger', recurringId: lunch.id }));
    expect(await only()).toMatchObject({ categoryId: SPLIT_CATEGORY_ID, splits: [{ amount: -1000 }, { amount: -250 }] });
  });

  it('pairs with one typed in that its first name didn’t match', async () => {
    const { body: typed } = await typeIn({ payee: 'Pret', amount: -1200 });
    await waits(payment({ payee: 'SUMUP 1234' }));
    expect(await awaiting()).toEqual(['Pret']);
    await waits(payment({ payee: 'PRET A MANGER' }));
    expect(await awaiting()).toEqual([]);
    expect(await only()).toMatchObject({ id: typed.id, pending: true, categoryId: seeded.food });
  });
});

const books = (fields: Partial<ImportedTransaction> = {}) => settles({ unsettled: true, ...fields });

describe('a payment booked because it was pending too long', () => {
  it('takes the amount it settles for in the end, once, with what was done to it kept', async () => {
    await waits(payment());
    const { id } = await only();
    await change(id, { categoryId: seeded.food });
    await books();
    expect(await only()).not.toHaveProperty('pending');
    await settles({ amount: -1900, date: '2026-12-16' });
    expect(await only()).toMatchObject({ id, amount: -1900, date: '2026-12-16', categoryId: seeded.food });
    await settles({ amount: -2000 });
    expect(await only()).toHaveProperty('amount', -1900);
  });

  it('follows the bank’s amount while it’s still unsettled, and isn’t rewritten when nothing changed', async () => {
    await books();
    const { id } = await only();
    const changing = vi.spyOn(testApp.repository, 'runAtOnce');
    await books();
    expect(changing).not.toHaveBeenCalled();
    await books({ amount: -1300 });
    expect(changing).toHaveBeenCalledTimes(1);
    changing.mockRestore();
    expect(await only()).toMatchObject({ id, amount: -1300 });
    await settles({ amount: -1500 });
    expect(await only()).toMatchObject({ id, amount: -1500 });
  });

  it('is put right even when it was booked before the app kept track', async () => {
    await settles();
    await books();
    await settles({ amount: -1900 });
    expect(await only()).toHaveProperty('amount', -1900);
  });

  it('is put right when it took the place of one typed in', async () => {
    const { body: typed } = await typeIn({});
    await books({ payee: 'PRET A MANGER' });
    expect(await only()).toMatchObject({ id: typed.id, source: 'bank' });
    await settles({ payee: 'PRET A MANGER', amount: -1300 });
    expect(await only()).toMatchObject({ id: typed.id, amount: -1300 });
  });

  it('is put right when it became the other side of a transfer', async () => {
    await testApp.call('POST', '/transactions', {
      accountId: seeded.cashAccount,
      date: '2026-12-15',
      amount: 1250,
      payee: 'Bank',
      categoryId: 'transfer',
      transferAccountId: seeded.bankAccount,
    });
    const { id } = await only();
    await books();
    expect(await only()).toMatchObject({ id, source: 'bank' });
    await settles({ amount: -1300 });
    expect(await only()).toMatchObject({ id, amount: -1300 });
  });
});

describe('a pending payment that never settles', () => {
  it('goes, with its split and the other side of its transfers', async () => {
    await waits(payment(), payment({ importId: 'p2' }));
    const [first, second] = await inAccount();
    await change(first!.id, { categoryId: 'transfer', transferAccountId: seeded.cashAccount });
    await testApp.call('PUT', `/transactions/${second!.id}/splits`, {
      splits: [
        { amount: -1000, categoryId: seeded.food },
        { amount: -250, categoryId: 'transfer', transferAccountId: seeded.cashAccount },
      ],
    });
    expect(await inCash()).toHaveLength(2);
    await waits();
    expect(await inAccount()).toEqual([]);
    expect(await inCash()).toEqual([]);
  });

  it('leaves the one typed in for it waiting again, for the next one to pair with', async () => {
    const { body: typed } = await typeIn({ note: 'With Sam' });
    await waits(payment({ payee: 'PRET A MANGER' }));
    expect(await only()).toMatchObject({ id: typed.id, note: 'With Sam', pending: true });
    await waits();
    expect(await awaiting()).toEqual(['Pret']);
    expect(await settles({ importId: 'booked', payee: 'PRET A MANGER' })).toEqual([]);
    expect(await only()).toMatchObject({ id: typed.id, note: 'With Sam', source: 'bank' });
  });

  it('leaves one typed in without a category when it was made a transfer since', async () => {
    const { body: typed } = await typeIn({});
    await waits(payment({ payee: 'PRET A MANGER' }));
    await change(typed.id, { categoryId: 'transfer', transferAccountId: seeded.cashAccount });
    await waits();
    expect(await inCash()).toEqual([]);
    expect(await testApp.repository.transactions.getTransaction(typed.id)).toMatchObject({ categoryId: null, awaitingBank: true });
  });

  it('is only dropped by its own account and id, and never once settled', async () => {
    await waits(payment(), payment({ importId: 'p2' }));
    await settles({ importId: 'p2' });
    await testApp.repository.pending.drop(seeded.cashAccount, 'p1');
    await testApp.repository.pending.drop(seeded.bankAccount, 'p2');
    expect(await inAccount()).toHaveLength(2);
    await testApp.repository.pending.drop(seeded.bankAccount, 'p1');
    expect(await inAccount()).toHaveLength(1);
  });
});
