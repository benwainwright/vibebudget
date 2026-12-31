import { INCOME_CATEGORY_ID, SPLIT_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { awaiting, bankSends, inAccount, seeded, testApp, typeIn } from '#test/support/hand-entered-fixtures.ts';
import { replacePending } from '#test/support/replace-pending.ts';

const pendingIn = (payments: Record<string, unknown>[], accountId = seeded.bankAccount) =>
  replacePending(
    { repository: testApp.repository, accountId },
    payments.map((payment) => ({ importId: 'p1', date: '2026-12-14', amount: -1250, payee: 'PRET A MANGER', memo: '', ...payment })),
  );

const typed = async (fields: Record<string, unknown> = {}) => {
  const { body } = await typeIn(fields);
  return body;
};

const isPaired = async (typedId: string) => {
  const { pending = false } = await testApp.repository.transactions.getTransaction(typedId);
  return pending;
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
    expect(await inAccount()).toEqual<unknown>([expect.objectContaining({ note: '2026-12-14', date: '2026-12-15' })]);
  });

  it('is the split paired with it while pending, once it settles for the same amount', async () => {
    const split = await typed({ amount: -3000, payee: 'Weekly shop', date: '2026-11-20', splits: HALVES() });
    await pendingIn([{ importId: 'tesco', payee: 'TESCO', amount: -3000 }]);
    const [tesco] = await testApp.repository.pending.listPending();
    await testApp.repository.typedIn.pair({ typedId: split.id, bankId: tesco!.id });
    expect(await bankSends('tesco', { payee: 'TESCO', amount: -3000 })).toEqual([]);
    expect(await inAccount()).toEqual<unknown>([expect.objectContaining({ id: split.id, categoryId: SPLIT_CATEGORY_ID, source: 'bank' })]);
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
    expect(await testApp.repository.transactions.getTransaction(late.id)).toMatchObject({ date: '2026-12-14', pending: true });
    expect(await testApp.repository.transactions.getTransaction(early.id)).toMatchObject({ date: '2026-12-13', pending: true });
  });

  it('happens as soon as you type in one that’s already pending', async () => {
    await pendingIn([{}]);
    expect(await typed()).toMatchObject({ payee: 'Pret', categoryId: seeded.food, pending: true });
    expect(await inAccount()).toHaveLength(1);
    expect(await awaiting()).toEqual([]);
  });

  it('lets go of a payment that’s no longer pending, but not of one that is', async () => {
    const pret = await typed();
    const tesco = await typed({ payee: 'Tesco', amount: -700 });
    const tescoPending = { importId: 'p2', payee: 'TESCO', amount: -700 };
    await pendingIn([{}, tescoPending]);
    expect(await isPaired(pret.id)).toBe(true);
    await pendingIn([tescoPending]);
    expect(await isPaired(pret.id)).toBe(false);
    expect(await isPaired(tesco.id)).toBe(true);
    await pendingIn([]);
    expect(await isPaired(tesco.id)).toBe(false);
  });

  it('offers them with the settled ones, likeliest first, and takes the bank’s final amount later', async () => {
    const lunch = await typed({ payee: 'Lunch', amount: -2000, note: 'With Sam' });
    await pendingIn([
      { importId: 'refund', payee: 'A', amount: 2000 },
      { importId: 'far', payee: 'B', amount: -2500, date: '2026-12-19', memo: 'far' },
      { importId: 'near', payee: 'C', amount: -2500, date: '2026-12-13', memo: 'near' },
    ]);
    await bankSends('settled', { payee: 'D', amount: -2500, date: '2026-12-16', memo: 'settled' });
    expect(await pairOptions(lunch.id)).toEqual(['near', 'settled', 'far']);
    const [near] = await testApp.repository.typedIn.pairOptions(lunch.id);
    const paired = await testApp.repository.typedIn.pair({ typedId: lunch.id, bankId: near!.id });
    expect(paired).toMatchObject({ id: lunch.id, payee: 'Lunch', amount: -2500, pending: true });
    await bankSends('near', { payee: 'C', amount: -2600, date: '2026-12-13' });
    const settled = await testApp.repository.transactions.getTransaction(lunch.id);
    expect(settled).toMatchObject({ payee: 'Lunch', amount: -2600, note: 'With Sam' });
    expect(settled).not.toHaveProperty('pending');
  });
});

const spentOn = (importId: string) => testApp.repository.pending.listSpentCategories(seeded.bankAccount, importId);

describe('a pending payment matched to a scheduled one, then dropped by the bank', () => {
  it('leaves the scheduled one overdue, to match or dismiss again', async () => {
    const { id: recurringId } = await testApp.call.body('POST', '/recurring', {
      name: 'Gym',
      frequency: 'monthly',
      query: 'payee = Nowhere',
      amount: -1250,
      anchorDate: '2026-12-08',
    });
    const { body: typed } = await typeIn({ date: '2026-12-10' });
    await bankSends('b1', { date: '2026-12-10', pending: true });
    const payment = `/recurring/${recurringId}/payments/2026-12-08` as const;
    expect(await testApp.call.status('POST', payment, { transactionId: typed.id })).toBe(200);
    await testApp.repository.pending.drop(seeded.bankAccount, 'b1');
    expect(await testApp.repository.transactions.getTransaction(typed.id)).toMatchObject({ awaitingBank: true, recurringId: null });
    expect(await testApp.call.status('POST', payment, { transactionId: null })).toBe(200);
  });
});

describe('what’s known of pending payments', () => {
  it('finds the categories a payment was spent on, whether pending or settled, in its own account', async () => {
    await pendingIn([{ categoryId: seeded.food }]);
    await pendingIn([{ categoryId: seeded.fun }], seeded.cashAccount);
    expect(await spentOn('p1')).toEqual([seeded.food]);
    await bankSends('settled', { categoryId: seeded.fun });
    expect(await spentOn('settled')).toEqual([seeded.fun]);
    await bankSends('uncategorised');
    expect(await spentOn('uncategorised')).toEqual([]);
    await bankSends('income', { amount: 500, categoryId: INCOME_CATEGORY_ID });
    expect(await spentOn('income')).toEqual([]);
  });
});
