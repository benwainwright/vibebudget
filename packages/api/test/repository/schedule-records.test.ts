import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import {
  add,
  category,
  inAccount,
  seeded,
  split,
  testApp,
} from '#test/support/review-fixes-fixtures.ts';

const schedule = async (name: string, categoryId: string | null = null) => {
  const { id } = await testApp.call.body('POST', '/recurring', {
    name,
    frequency: 'monthly',
    amount: -1000,
    anchorDate: '2026-12-01',
    query: `payee = "${name}"`,
    categoryId,
  });
  return id;
};

const pay = async (payee: string, extra: Record<string, unknown> = {}) => {
  await add({ accountId: seeded.current, date: '2026-12-03', amount: -1000, payee, extra });
  const items = await inAccount(seeded.current);
  return items.find((item) => item.payee === payee || item.categoryId === TRANSFER_CATEGORY_ID)!.id;
};

const settle = (recurringId: string, transactionId: string | null) =>
  testApp.repository.schedulePayments.settlePayment({
    recurringId,
    due: '2026-12-01',
    today: '2026-12-14',
    transactionId,
  });

const reload = (id: string) => testApp.repository.transactions.getTransaction(id);

describe('schedules', () => {
  it('each have their own changed payments', async () => {
    const [gym, rent] = [await schedule('Gym'), await schedule('Rent')];
    const change = { date: '2027-01-02', amount: -1200, splits: [] };
    await testApp.repository.schedulePayments.changePayment({
      recurringId: rent,
      due: '2027-01-01',
      change,
    });
    const listed = await testApp.repository.schedules.listRecurring();
    expect(listed.map(({ id, changes }) => [id, changes])).toEqual([
      [gym, []],
      [rent, [{ due: '2027-01-01', ...change }]],
    ]);
  });

  it('can have only a category there is', async () => {
    const gym = await schedule('Gym');
    expect(await testApp.call.status('PATCH', `/recurring/${gym}`, { categoryId: 'missing' })).toBe(
      404,
    );
    expect(await testApp.call.status('PATCH', `/recurring/${gym}`, { categoryId: 'income' })).toBe(
      200,
    );
  });

  it('say which payments were matched by hand', async () => {
    const [gym, rent] = [await schedule('Gym'), await schedule('Rent')];
    const paid = await pay('Pool');
    await settle(gym, paid);
    await testApp.repository.imports.importNew(seeded.cash, [
      {
        importId: 'rent',
        date: '2026-12-02',
        amount: -1000,
        payee: 'Rent',
        memo: '',
        recurringId: rent,
      },
    ]);
    const matches = await testApp.repository.schedules.recurringMatches();
    expect(matches).toEqual([
      {
        recurringId: gym,
        date: '2026-12-01',
        transaction: { date: '2026-12-03', amount: -1000 },
        dismissed: false,
        byHand: true,
      },
      {
        recurringId: rent,
        date: '2026-12-02',
        transaction: { date: '2026-12-02', amount: -1000 },
        dismissed: false,
        byHand: false,
      },
    ]);
  });
});

describe('matching a payment by hand', () => {
  it('matches the one chosen, and gives it the schedule’s category', async () => {
    const bills = await category('Bills');
    const gym = await schedule('Gym', bills.id);
    const [other, chosen] = [await pay('Nearer'), await pay('Pool')];
    await settle(gym, chosen);
    expect(await reload(chosen)).toMatchObject({ recurringId: gym, categoryId: bills.id });
    expect(await reload(other)).toMatchObject({ recurringId: null, categoryId: null });
  });

  it('leaves a split and a transfer as they are', async () => {
    const bills = await category('Bills');
    const food = await category('Food');
    const [gym, rent] = [await schedule('Gym', bills.id), await schedule('Rent', bills.id)];
    const shop = await pay('Shop');
    await split(shop, [
      { categoryId: food.id, amount: -400 },
      { categoryId: bills.id, amount: -600 },
    ]);
    await settle(gym, shop);
    expect(await reload(shop)).toMatchObject({ recurringId: gym, categoryId: SPLIT_CATEGORY_ID });
    const move = await pay('Move', { transferAccountId: seeded.cash });
    await settle(rent, move);
    expect(await reload(move)).toMatchObject({ recurringId: rent, transferAccountId: seeded.cash });
    expect(await inAccount(seeded.cash)).toHaveLength(1);
  });
});

const importing = (importId: string, fields: Record<string, unknown>) =>
  testApp.repository.imports.importNew(seeded.current, [
    { importId, date: '2027-01-01', amount: -1000, payee: importId, memo: '', ...fields },
  ]);

const planned = async () => {
  const [bills, food] = [await category('Bills'), await category('Food')];
  const [gym, rent] = [await schedule('Gym'), await schedule('Rent')];
  const parts = [
    { categoryId: food.id, amount: -400 },
    { categoryId: bills.id, amount: -600 },
  ];
  const change = { date: '2027-01-01', amount: -1000, splits: parts };
  await testApp.repository.schedulePayments.changePayment({
    recurringId: rent,
    due: '2027-01-01',
    change,
  });
  return { bills, gym, rent };
};

const categories = async () => {
  const items = await inAccount(seeded.current);
  return Object.fromEntries(items.map(({ payee, categoryId }) => [payee, categoryId]));
};

describe('a payment arriving with a planned split', () => {
  it('is split only if it pays that schedule, and the first time it’s paid', async () => {
    const { gym, rent } = await planned();
    await testApp.repository.imports.importNew(seeded.current, [
      {
        importId: 'gym',
        date: '2027-01-01',
        amount: -1000,
        payee: 'gym',
        memo: '',
        recurringId: gym,
      },
      {
        importId: 'rent',
        date: '2027-01-01',
        amount: -1000,
        payee: 'rent',
        memo: '',
        recurringId: rent,
      },
    ]);
    await importing('again', { recurringId: rent });
    expect(await categories()).toEqual({ gym: null, rent: SPLIT_CATEGORY_ID, again: null });
  });

  it('isn’t split when you chose its category', async () => {
    const { bills, rent } = await planned();
    await importing('rent', { recurringId: rent, categoryId: bills.id, categoryByHand: true });
    expect(await categories()).toEqual({ rent: bills.id });
  });
});

describe('a transfer’s other side', () => {
  it.each([
    { days: 'five', date: '2026-12-08', count: 1 },
    { days: 'six', date: '2026-12-09', count: 2 },
  ])('makes $count in all when the bank’s comes $days days later', async ({ date, count }) => {
    await add({
      accountId: seeded.current,
      date: '2026-12-03',
      amount: -500,
      payee: 'Move',
      extra: { transferAccountId: seeded.cash },
    });
    await testApp.repository.imports.importNew(seeded.cash, [
      { importId: 'in', date, amount: 500, payee: 'FROM CURRENT', memo: '' },
    ]);
    expect(await inAccount(seeded.cash)).toHaveLength(count);
  });

  it('is taken once, by one payment', async () => {
    await add({
      accountId: seeded.current,
      date: '2026-12-03',
      amount: -500,
      payee: 'Move',
      extra: { transferAccountId: seeded.cash },
    });
    await add({
      accountId: seeded.current,
      date: '2026-12-03',
      amount: -500,
      payee: 'Move',
      extra: { transferAccountId: seeded.cash },
    });
    const payment = { date: '2026-12-04', amount: 500, payee: 'FROM CURRENT', memo: '' };
    const added = await testApp.repository.imports.importNew(
      seeded.cash,
      ['a', 'b', 'c'].map((importId) => ({ ...payment, importId })),
    );
    expect(added).toEqual(['c']);
    expect(await inAccount(seeded.cash)).toHaveLength(3);
  });
});
