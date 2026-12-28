import { SPLIT_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { bankSends, inAccount, seeded, testApp, typeIn } from '#test/support/hand-entered-fixtures.ts';

const pendingIn = (payments: Record<string, unknown>[], accountId = seeded.bankAccount) =>
  testApp.repository.pending.replacePending(
    accountId,
    payments.map((payment) => ({ importId: 'p1', date: '2026-12-14', amount: -1250, payee: 'PRET A MANGER', memo: '', ...payment })),
  );

const typed = async (fields: Record<string, unknown> = {}) => {
  const { body } = await typeIn(fields);
  return body;
};

const pairedWith = async (typedId: string) => {
  const { pendingImportId } = await testApp.repository.transactions.getTransaction(typedId);
  return pendingImportId;
};

const pairOptions = async (typedId: string) => {
  const options = await testApp.repository.typedIn.pairOptions(typedId);
  return options.map(({ memo }) => memo);
};

const HALVES = () => [
  { categoryId: seeded.food, amount: -2000 },
  { categoryId: seeded.fun, amount: -1000 },
];

describe('which one typed in the bank’s becomes', () => {
  it.each([
    ['the nearest typed in first', ['2026-12-14', '2026-12-11']],
    ['the nearest typed in last', ['2026-12-11', '2026-12-14']],
  ])('is the nearest in date, with %s', async (_order, dates) => {
    for (const date of dates) {
      await typed({ date, note: date });
    }
    await bankSends('b1');
    expect(await inAccount()).toEqual([expect.objectContaining({ note: '2026-12-14', date: '2026-12-15' })]);
  });

  it('is the split paired with it while pending, once it settles for the same amount', async () => {
    const split = await typed({ amount: -3000, payee: 'Weekly shop', splits: HALVES() });
    await pendingIn([{ importId: 'tesco', payee: 'TESCO', amount: -3000 }]);
    await testApp.repository.pendingPairs.pairWithPending(split.id, { accountId: seeded.bankAccount, importId: 'tesco' });
    expect(await bankSends('tesco', { payee: 'TESCO', amount: -3000 })).toEqual([]);
    expect(await inAccount()).toEqual([expect.objectContaining({ id: split.id, categoryId: SPLIT_CATEGORY_ID, awaitingBank: false })]);
  });
});

describe('typing in one the bank has sent', () => {
  it.each([
    ['first', ['2026-12-14', '2026-12-16']],
    ['last', ['2026-12-16', '2026-12-14']],
  ])('pairs it with the nearest when that was sent %s', async (_order, dates) => {
    for (const date of dates) {
      await bankSends(date, { date, memo: date });
    }
    expect(await typed()).toMatchObject({ awaitingBank: false, date: '2026-12-14', memo: '2026-12-14' });
  });

  it('waits when the bank sent it to another account', async () => {
    await testApp.repository.imports.importNew(seeded.cashAccount, [
      { importId: 'elsewhere', date: '2026-12-14', amount: -1250, payee: 'PRET A MANGER', memo: '' },
    ]);
    expect(await typed()).toHaveProperty('awaitingBank', true);
  });

  it('keeps the note typed in, or else the bank transaction’s', async () => {
    const noted = await typed({ payee: 'Lunch', amount: -2000, note: 'With Sam' });
    const plain = await typed({ payee: 'Lunch', amount: -2000 });
    await bankSends('b1', { payee: 'COSTA', amount: -1990 });
    await bankSends('b2', { payee: 'COSTA', amount: -1980 });
    const sent = await inAccount();
    for (const { id } of sent) {
      await testApp.call('PATCH', `/transactions/${id}`, { note: 'From the bank' });
    }
    const [first, second] = sent;
    expect(await testApp.repository.typedIn.pair({ typedId: noted.id, bankId: first!.id })).toHaveProperty('note', 'With Sam');
    expect(await testApp.repository.typedIn.pair({ typedId: plain.id, bankId: second!.id })).toHaveProperty('note', 'From the bank');
  });
});

describe('the bank’s transactions to pick from', () => {
  it('lists the likeliest first whichever account they’re in, and the same account’s first when equally likely', async () => {
    const lunch = await typed({ payee: 'Lunch', amount: -2000 });
    const elsewhere = { importId: 'x', date: '2026-12-14', amount: -2000, payee: 'LUNCH', memo: 'elsewhere' };
    await testApp.repository.imports.importNew(seeded.cashAccount, [elsewhere]);
    await bankSends('b2', { payee: 'B', amount: -2100, date: '2026-12-16', memo: 'near' });
    await bankSends('b3', { payee: 'C', amount: -2100, date: '2026-12-20', memo: 'far' });
    await bankSends('b1', { payee: 'A', amount: -2100, date: '2026-12-15', memo: 'nearest' });
    expect(await pairOptions(lunch.id)).toEqual(['elsewhere', 'nearest', 'near', 'far']);
    await bankSends('b4', { payee: 'D', amount: -2050, date: '2026-12-14', memo: 'as likely here' });
    await testApp.repository.imports.importNew(seeded.cashAccount, [
      { ...elsewhere, importId: 'y', payee: 'E', amount: -2050, memo: 'as likely elsewhere' },
    ]);
    const options = await pairOptions(lunch.id);
    expect(options.slice(0, 3)).toEqual(['elsewhere', 'as likely here', 'as likely elsewhere']);
  });
});

describe('pairing with pending payments', () => {
  it('gives each payment its own, the nearest in date first', async () => {
    const early = await typed({ date: '2026-12-11' });
    const late = await typed({ date: '2026-12-14' });
    await pendingIn([
      { importId: 'p1', date: '2026-12-14' },
      { importId: 'p2', date: '2026-12-13' },
    ]);
    expect(await pairedWith(late.id)).toBe('p1');
    expect(await pairedWith(early.id)).toBe('p2');
  });

  it('chooses the nearest whichever was typed in first', async () => {
    const late = await typed({ date: '2026-12-14' });
    const early = await typed({ date: '2026-12-11' });
    await pendingIn([{ date: '2026-12-14' }]);
    expect(await pairedWith(late.id)).toBe('p1');
    expect(await pairedWith(early.id)).toBeUndefined();
  });

  it('pairs a split only when the amounts match, but others when they’re close', async () => {
    const split = await typed({ amount: -3000, payee: 'Tesco', splits: HALVES() });
    await pendingIn([{ payee: 'TESCO', amount: -3100 }]);
    expect(await pairedWith(split.id)).toBeUndefined();
    await pendingIn([{ payee: 'TESCO', amount: -3000 }]);
    expect(await pairedWith(split.id)).toBe('p1');
    const whole = await typed({ amount: -1250 });
    await pendingIn([{ importId: 'p2', amount: -1300 }]);
    expect(await pairedWith(whole.id)).toBe('p2');
  });

  it('lets go of a payment that’s no longer pending, but not of one that is', async () => {
    const pret = await typed();
    const tesco = await typed({ payee: 'Tesco', amount: -700 });
    const tescoPending = { importId: 'p2', payee: 'TESCO', amount: -700 };
    await pendingIn([{}, tescoPending]);
    expect(await pairedWith(pret.id)).toBe('p1');
    await pendingIn([tescoPending]);
    expect(await pairedWith(pret.id)).toBeUndefined();
    expect(await pairedWith(tesco.id)).toBe('p2');
    await pendingIn([]);
    expect(await pairedWith(tesco.id)).toBeUndefined();
  });

  it('offers payments going the same way, the likeliest first whichever account they’re in', async () => {
    const lunch = await typed({ payee: 'Lunch', amount: -2000 });
    await pendingIn([{ importId: 'elsewhere', payee: 'LUNCH', amount: -2500 }], seeded.cashAccount);
    await pendingIn([
      { importId: 'refund', payee: 'A', amount: 2000 },
      { importId: 'far', payee: 'B', amount: -2500, date: '2026-12-19' },
      { importId: 'near', payee: 'C', amount: -2500, date: '2026-12-13' },
      { importId: 'middling', payee: 'D', amount: -2500, date: '2026-12-16' },
    ]);
    const options = await testApp.repository.pendingPairs.pendingPairOptions(lunch.id);
    expect(options.map(({ importId }) => importId)).toEqual(['elsewhere', 'near', 'middling', 'far']);
    const refund = await typed({ payee: 'Refund', amount: 9000 });
    const refunds = await testApp.repository.pendingPairs.pendingPairOptions(refund.id);
    expect(refunds.map(({ importId }) => importId)).toEqual(['refund']);
  });

  it('gives a category chosen for the payment to the one typed in, as chosen by hand unless it’s none', async () => {
    const pret = await typed({ categoryId: null });
    await pendingIn([{ importId: 'p0', payee: 'BOOTS', amount: -99_999, date: '2026-12-15' }, {}]);
    const choose = (categoryId: string | null) =>
      testApp.repository.pending.categorisePending({
        accountId: seeded.bankAccount,
        importId: 'p1',
        choice: { categoryId, transferAccountId: null },
      });
    expect(await choose(seeded.fun)).toMatchObject({ importId: 'p1', categoryId: seeded.fun, typedId: pret.id });
    expect(await testApp.repository.transactions.getTransaction(pret.id)).toMatchObject({ categoryId: seeded.fun, categoryByHand: true });
    expect(await choose(null)).toMatchObject({ importId: 'p1', categoryId: null });
    expect(await testApp.repository.transactions.getTransaction(pret.id)).toMatchObject({ categoryId: null, categoryByHand: false });
  });
});

describe('what’s known of pending payments', () => {
  it('counts only a category you chose as chosen, and lets rules change the others', async () => {
    const { pending } = testApp.repository;
    const chosen = () => pending.pendingChoices(seeded.bankAccount);
    const saved = async () => {
      const listed = await pending.listPending();
      return listed.map(({ categoryId }) => categoryId);
    };
    const payment = { importId: 'p1', date: '2026-12-14', amount: -500, payee: 'BOOTS', memo: '' };
    await pending.savePending(seeded.bankAccount, { ...payment, categoryId: seeded.food });
    expect(await chosen()).toEqual(new Map());
    await pending.savePending(seeded.bankAccount, { ...payment, categoryId: seeded.fun });
    expect(await saved()).toEqual([seeded.fun]);
    const choice = { categoryId: seeded.food, transferAccountId: null };
    await pending.categorisePending({ accountId: seeded.bankAccount, importId: 'p1', choice });
    await pending.savePending(seeded.bankAccount, { ...payment, categoryId: seeded.fun });
    expect(await saved()).toEqual([seeded.food]);
    expect(await chosen()).toEqual(new Map([['p1', { ...choice, categoryByHand: true }]]));
    await pendingIn([{ payee: 'BOOTS', categoryId: seeded.fun }]);
    expect(await saved()).toEqual([seeded.food]);
  });

  it('counts money going out of budget accounts as spending, a split part by part', async () => {
    const { id: savings } = await testApp.call.body('POST', '/accounts', { name: 'Savings', type: 'savings', onBudget: false });
    await typed({ amount: -3000, payee: 'Tesco', splits: HALVES() });
    await typed({
      amount: -500,
      payee: 'Boots',
      splits: [
        { categoryId: seeded.food, amount: -100 },
        { categoryId: seeded.fun, amount: -400 },
      ],
    });
    await pendingIn([
      { importId: 'tesco', payee: 'TESCO', amount: -3000 },
      { importId: 'boots', payee: 'BOOTS', amount: -500 },
      { importId: 'refund', payee: 'ASDA', amount: 700, categoryId: seeded.food },
    ]);
    await pendingIn([{ importId: 'tesco', payee: 'X', amount: -10, categoryId: seeded.fun }], savings);
    const spending = await testApp.repository.pending.pendingSpending();
    expect(spending.map(({ importId, categoryId, amount }) => [importId, categoryId, amount])).toEqual([
      ['boots', seeded.food, -100],
      ['boots', seeded.fun, -400],
      ['tesco', seeded.food, -2000],
      ['tesco', seeded.fun, -1000],
    ]);
  });

  it('finds the categories a payment was spent on, whether pending or settled, in its own account', async () => {
    await pendingIn([{ categoryId: seeded.food }]);
    await pendingIn([{ categoryId: seeded.fun }], seeded.cashAccount);
    const spentOn = (importId: string) => testApp.repository.pending.spentCategories(seeded.bankAccount, importId);
    expect(await spentOn('p1')).toEqual([seeded.food]);
    await bankSends('settled', { categoryId: seeded.fun });
    expect(await spentOn('settled')).toEqual([seeded.fun]);
    await bankSends('uncategorised');
    expect(await spentOn('uncategorised')).toEqual([]);
  });
});
