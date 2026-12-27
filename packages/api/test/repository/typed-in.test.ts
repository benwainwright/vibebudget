import { inTextOrder, SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import {
  bankSends,
  inAccount,
  seeded,
  testApp,
  typeIn,
} from '#test/support/hand-entered-fixtures.ts';
import { textContaining } from '#test/support/matchers.ts';

const balance = async () => {
  const accounts = await testApp.call.body('GET', '/accounts');
  return accounts.find((account) => account.id === seeded.bankAccount)!.balance;
};

const activity = async () => {
  const { groups } = await testApp.call.body('GET', '/budget/2026-12');
  return groups.flatMap((group) => group.categories).find((line) => line.id === seeded.food)!
    .activity;
};

describe('transactions typed in by hand', () => {
  it('waits for the bank’s, then becomes it, keeping the payee and category typed in', async () => {
    const { body: typed } = await typeIn({ note: 'Lunch with Sam' });
    expect(typed).toMatchObject({ awaitingBank: true, source: 'manual', categoryId: seeded.food });
    const awaiting = await testApp.call.body('GET', '/transactions/awaiting');
    expect(awaiting.map((tx) => tx.id)).toEqual([typed.id]);

    expect(await bankSends('b1', { amount: -1400 })).toEqual([]);
    expect(await inAccount()).toEqual([
      expect.objectContaining({
        id: typed.id,
        amount: -1400,
        date: '2026-12-15',
        payee: 'Pret',
        categoryId: seeded.food,
        note: 'Lunch with Sam',
        memo: 'card',
        awaitingBank: false,
        source: 'bank',
      }),
    ]);
    expect(await testApp.call.body('GET', '/transactions/awaiting')).toEqual([]);
    expect(await bankSends('b1', { amount: -1400 })).toEqual([]);
    expect(await inAccount()).toHaveLength(1);
  });

  it('pairs the nearest of several waiting, and leaves alone one the bank sent before', async () => {
    await bankSends('old', { payee: 'COSTA', date: '2026-12-10', amount: -999 });
    const { body: far } = await typeIn({ date: '2026-12-10' });
    const { body: near } = await typeIn({ date: '2026-12-14' });
    expect(await bankSends('old', { payee: 'COSTA', date: '2026-12-10', amount: -999 })).toEqual(
      [],
    );
    await testApp.repository.imports.importNew(seeded.bankAccount, [
      { importId: 'old', date: '2026-12-10', amount: -999, payee: 'COSTA', memo: '' },
      { importId: 'b1', date: '2026-12-15', amount: -1250, payee: 'PRET', memo: '' },
    ]);
    const updatedAwaiting = await testApp.call.body('GET', '/transactions/awaiting');
    const awaiting = updatedAwaiting.map((tx) => tx.id);
    expect(awaiting).toEqual([far.id]);
    expect(near.awaitingBank).toBe(true);
  });

  it('takes a transfer in an account the bank doesn’t send, whole or as a part of a split', async () => {
    const transfer = {
      accountId: seeded.cashAccount,
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.bankAccount,
    };
    const { body: whole } = await typeIn({ ...transfer, payee: 'Transfer' });
    expect(whole).toMatchObject({
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.bankAccount,
      amount: -1250,
    });
    const { body: split } = await typeIn({
      accountId: seeded.cashAccount,
      categoryId: null,
      splits: [
        { categoryId: seeded.food, amount: -1000 },
        { categoryId: TRANSFER_CATEGORY_ID, amount: -250, transferAccountId: seeded.bankAccount },
      ],
    });
    expect(split.splits).toMatchObject([
      { categoryId: seeded.food },
      { transferAccountId: seeded.bankAccount, amount: -250 },
    ]);
    const arrived = await inAccount();
    expect(arrived.map(({ amount }) => amount).toSorted((first, second) => first - second)).toEqual(
      [250, 1250],
    );
  });

  it('refuses a transfer in an account whose bank sends its own', async () => {
    const refused = {
      status: 400,
      body: { error: textContaining('The bank sends transfers from this account itself') },
    };
    const transfer = { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cashAccount };
    expect(await typeIn(transfer)).toMatchObject(refused);
    expect(
      await typeIn({
        categoryId: null,
        splits: [
          { categoryId: seeded.food, amount: -1000 },
          { ...transfer, amount: -250 },
        ],
      }),
    ).toMatchObject(refused);
    expect(await inAccount()).toEqual([]);
  });

  it('doesn’t pair with a different payment, and doesn’t wait in an account the bank doesn’t send', async () => {
    await typeIn({});
    expect(await bankSends('b1', { payee: 'COSTA', amount: -1600 })).toEqual(['b1']);
    expect(await testApp.call.body('GET', '/transactions/awaiting')).toHaveLength(1);
    const { body: cash } = await typeIn({ accountId: seeded.cashAccount });
    expect(cash.awaitingBank).toBe(false);
  });

  it('pairs at once with one the bank sent already, dated the same day or later', async () => {
    await bankSends('earlier', { date: '2026-12-13' });
    await bankSends('later', { date: '2026-12-18' });
    await bankSends('b1');
    const { body: typed } = await typeIn({});
    expect(typed).toMatchObject({
      awaitingBank: false,
      date: '2026-12-15',
      amount: -1250,
      payee: 'Pret',
    });
    const inAccountResult = await inAccount();
    expect(inAccountResult.map((tx) => tx.date)).toEqual([
      '2026-12-18',
      '2026-12-15',
      '2026-12-13',
    ]);
  });

  it('pairs by hand with any of the bank’s transactions near it, likeliest first', async () => {
    const { body: typed } = await typeIn({ payee: 'Lunch', amount: -2000 });
    await bankSends('costa', { payee: 'COSTA', amount: -1990, date: '2026-12-16' });
    await bankSends('pret', { amount: -2000, date: '2026-12-20' });
    await bankSends('refund', { amount: 2000 });
    await bankSends('old', { date: '2026-11-01' });
    const options = await testApp.call.body('GET', `/transactions/${typed.id}/pair-options`);
    expect(options.map((tx) => tx.payee)).toEqual(['COSTA', 'PRET A MANGER']);

    const paired = await testApp.call.body('POST', `/transactions/${typed.id}/pair`, {
      bankTransactionId: options[0]!.id,
    });
    expect(paired).toMatchObject({
      id: typed.id,
      payee: 'Lunch',
      amount: -1990,
      date: '2026-12-16',
      awaitingBank: false,
    });
    const inAccountResult = await inAccount();
    expect(inAccountResult.map((tx) => tx.payee).toSorted(inTextOrder)).toEqual([
      'Lunch',
      'PRET A MANGER',
      'PRET A MANGER',
      'PRET A MANGER',
    ]);
    const { body: again } = await typeIn({ date: '2026-12-25', payee: 'Other', amount: -7 });
    expect(
      await testApp.call.status('POST', `/transactions/${again.id}/pair`, {
        bankTransactionId: paired.id,
      }),
    ).toBe(400);
    expect(
      await testApp.call.status('POST', `/transactions/${paired.id}/pair`, {
        bankTransactionId: options[1]!.id,
      }),
    ).toBe(400);
  });

  it('asks for a split’s parts to be changed when the bank’s amount is different', async () => {
    const { body: typed } = await typeIn({
      amount: -3000,
      payee: 'Tesco',
      splits: [
        { categoryId: seeded.food, amount: -2000 },
        { categoryId: seeded.fun, amount: -1000, payee: 'Toy shop' },
      ],
    });
    expect(typed).toMatchObject({ categoryId: SPLIT_CATEGORY_ID, awaitingBank: true });
    expect(typed.splits).toHaveLength(2);
    expect(await bankSends('tesco', { payee: 'TESCO STORES', amount: -3200 })).toEqual(['tesco']);
    const [bank] = await testApp.call.body('GET', `/transactions/${typed.id}/pair-options`);
    expect(
      await testApp.call.status('POST', `/transactions/${typed.id}/pair`, {
        bankTransactionId: bank!.id,
      }),
    ).toBe(400);
    const paired = await testApp.call.body('POST', `/transactions/${typed.id}/pair`, {
      bankTransactionId: bank!.id,
      splits: [
        { categoryId: seeded.food, amount: -2200 },
        { categoryId: seeded.fun, amount: -1000, payee: 'Toy shop' },
      ],
    });
    expect(paired).toMatchObject({ amount: -3200, payee: 'Tesco', categoryId: SPLIT_CATEGORY_ID });
    expect(paired.splits.map((part) => part.amount)).toEqual([-2200, -1000]);
  });

  it('pairs a split exactly, keeping its parts', async () => {
    const { body: typed } = await typeIn({
      amount: -3000,
      payee: 'Tesco',
      splits: [
        { categoryId: seeded.food, amount: -2000 },
        { categoryId: seeded.fun, amount: -1000 },
      ],
    });
    await bankSends('tesco', { payee: 'TESCO', amount: -3000 });
    const [paired] = await inAccount();
    expect(paired).toMatchObject({ id: typed.id, categoryId: SPLIT_CATEGORY_ID });
    expect(paired!.splits).toHaveLength(2);
  });

  it('can stop waiting, and turns away bad entries', async () => {
    const { body: typed } = await typeIn({});
    expect(await testApp.call.body('POST', `/transactions/${typed.id}/keep`)).toHaveProperty(
      'awaitingBank',
      false,
    );
    expect(await testApp.call.status('POST', `/transactions/${typed.id}/keep`)).toBe(400);
    expect(await testApp.call.status('GET', `/transactions/${typed.id}/pair-options`)).toBe(400);
    await bankSends('refund', { amount: 500, payee: 'REFUND' });
    const { body: refund } = await typeIn({
      amount: 500,
      payee: 'Shop refund',
      date: '2026-12-20',
    });
    const pairOptions = await testApp.call.body('GET', `/transactions/${refund.id}/pair-options`);
    expect(pairOptions.map((tx) => tx.amount)).toEqual([500]);
    expect(await typeIn({ payee: '' })).toHaveProperty('status', 400);
    expect(
      await typeIn({
        splits: [
          { categoryId: seeded.food, amount: -1 },
          { categoryId: seeded.fun, amount: -1 },
        ],
      }),
    ).toHaveProperty('status', 400);
  });
});

describe('typed in and waiting, off the books', () => {
  it('counts towards nothing until it’s paired or kept, then counts once', async () => {
    await bankSends('first', {
      payee: 'COSTA',
      amount: -500,
      date: '2026-12-01',
      categoryId: seeded.food,
    });
    const { body: typed } = await typeIn({});
    expect(await balance()).toBe(-500);
    expect(await activity()).toBe(-500);
    const inAccountResult = await inAccount();
    expect(inAccountResult.map((tx) => tx.payee)).toEqual(['COSTA']);
    expect(
      await testApp.call.body('GET', '/reports/spending?from=2026-12&to=2026-12'),
    ).toHaveProperty('rows', [
      expect.objectContaining({ categoryId: seeded.food, amounts: [500] }),
    ]);
    expect(await testApp.call.body('GET', '/dashboard')).toHaveProperty('toCategorise', []);

    await bankSends('b1');
    expect(await balance()).toBe(-1750);
    expect(await activity()).toBe(-1750);
    const updatedInAccountResult = await inAccount();
    expect(updatedInAccountResult.map((tx) => tx.id)).toContain(typed.id);

    const { body: kept } = await typeIn({
      payee: 'Window cleaner',
      amount: -2000,
      date: '2026-12-02',
    });
    expect(await balance()).toBe(-1750);
    await testApp.call('POST', `/transactions/${kept.id}/keep`);
    expect(await balance()).toBe(-3750);
  });
});

describe('one typed in without a category', () => {
  it('takes the one rules gave the bank’s, arriving after it or before', async () => {
    const { body: later } = await typeIn({ categoryId: null });
    await bankSends('b1', { categoryId: seeded.fun });
    const inAccountResult = await inAccount();
    expect(inAccountResult.find((tx) => tx.id === later.id)).toMatchObject({
      categoryId: seeded.fun,
      categoryByHand: false,
    });

    await bankSends('b2', {
      payee: 'Boots',
      amount: -700,
      categoryId: seeded.fun,
      categoryByHand: true,
    });
    const { body: before } = await typeIn({
      categoryId: null,
      payee: 'Chemist',
      amount: -650,
      date: '2026-12-13',
    });
    const updatedInAccountResult = await inAccount();
    const bank = updatedInAccountResult.find((tx) => tx.payee === 'Boots');
    const paired = await testApp.call('POST', `/transactions/${before.id}/pair`, {
      bankTransactionId: bank!.id,
    });
    expect(paired).toMatchObject({
      status: 200,
      body: { categoryId: seeded.fun, categoryByHand: true, payee: 'Chemist' },
    });
  });

  it('stays without one when the bank’s has none, or is a transfer', async () => {
    const { body: typed } = await typeIn({ categoryId: null });
    await bankSends('b1', {
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.cashAccount,
    });
    const { body: other } = await typeIn({ categoryId: null, payee: 'Costa', amount: -300 });
    await bankSends('b2', { payee: 'COSTA', amount: -300 });
    for (const { id } of [typed, other]) {
      const inAccountResult = await inAccount();
      expect(inAccountResult.find((tx) => tx.id === id)).toMatchObject({
        categoryId: null,
        transferAccountId: null,
      });
    }
  });
});

describe('one still waiting for the bank’s', () => {
  it('can’t be a transfer, whole or in part, as it isn’t on the books yet', async () => {
    const {
      body: { id },
    } = await typeIn({});
    const refused = { status: 400, body: { error: textContaining('waiting for the bank') } };
    expect(
      await testApp.call('PATCH', `/transactions/${id}`, { transferAccountId: seeded.cashAccount }),
    ).toMatchObject(refused);
    expect(
      await testApp.call('PUT', `/transactions/${id}/splits`, {
        splits: [
          { categoryId: seeded.food, amount: -1000 },
          { categoryId: TRANSFER_CATEGORY_ID, amount: -250, transferAccountId: seeded.cashAccount },
        ],
      }),
    ).toMatchObject(refused);
    expect(
      await testApp.call.body('GET', `/transactions?accountId=${seeded.cashAccount}`),
    ).toHaveProperty('items', []);
  });
});
