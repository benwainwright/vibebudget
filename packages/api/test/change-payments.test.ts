import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;
let accountId: string;
let expenses: string;
let fun: string;
let pay: string;

// Today is 14 December 2026. Pay is due on the 18th, and comes on the 15th this month with £1,400 of expenses.
const DUE = '2026-12-18';
beforeEach(async () => {
  t = await createTestApp();
  accountId = (await t.call('POST', '/accounts', { name: 'Current', type: 'current' })).body.id;
  const group = (await t.call('POST', '/groups', { name: 'All' })).body;
  expenses = (await t.call('POST', '/categories', { groupId: group.id, name: 'Expenses' })).body.id;
  fun = (await t.call('POST', '/categories', { groupId: group.id, name: 'Fun' })).body.id;
  pay = (
    await t.call('POST', '/recurring', {
      name: 'Salary',
      frequency: 'monthly',
      amount: 300000,
      anchorDate: DUE,
      categoryId: 'income',
      isSalary: true,
      query: 'payee ~ acme and amount >= 2700 and amount <= 3300',
    })
  ).body.id;
});
afterEach(async () => {
  await t.close();
});

const planned = () => ({
  date: '2026-12-15',
  amount: 440000,
  splits: [
    { categoryId: 'income', amount: 300000 },
    { categoryId: expenses, amount: 140000 },
  ],
});
const change = (fields: Record<string, unknown> = {}, due = DUE, id = pay) =>
  t.call('PUT', `/recurring/${id}/changes/${due}`, { ...planned(), ...fields });
const unchange = (due = DUE) => t.call('DELETE', `/recurring/${pay}/changes/${due}`);
const summary = async () => (await t.call('GET', '/recurring')).body[0];
const upcoming = async () => (await t.call('GET', '/dashboard')).body.upcoming;
const transactions = async () => (await t.call('GET', '/transactions')).body.items;
const arrive = (importId: string, amount: number, date = '2026-12-15', extra: Record<string, unknown> = {}) =>
  t.repository.imports.importNew(accountId, [
    { importId, date, amount, payee: 'ACME LTD', memo: '', categoryId: 'income', recurringId: pay, ...extra },
  ]);
const parts = (transaction: { splits: { categoryId: string; amount: number }[] }) =>
  transaction.splits.map((part) => [part.categoryId, part.amount]);

describe('changing one payment', () => {
  it('changes that one, and can be put back', async () => {
    expect((await change()).status).toBe(200);
    expect(await upcoming()).toMatchObject([{ date: '2026-12-15', due: DUE, amount: 440000, splits: planned().splits }]);
    expect(await summary()).toMatchObject({ nextDue: '2026-12-15', next: { due: DUE, usual: { amount: 300000 } } });
    // Changed again.
    await change({ date: '2026-12-16', amount: 310000, splits: [] });
    expect(await upcoming()).toMatchObject([{ date: '2026-12-16', amount: 310000, splits: [] }]);
    expect((await unchange()).status).toBe(200);
    expect(await upcoming()).toMatchObject([{ date: DUE, amount: 300000 }]);
  });

  it('refuses one that isn’t scheduled, is settled, or would run into another', async () => {
    expect((await change({}, '2026-12-19')).body.error).toBe('Salary has no payment on that date');
    expect((await change({}, DUE, 'missing')).status).toBe(404);
    expect((await change({ splits: [planned().splits[0], { categoryId: 'missing', amount: 140000 }] })).status).toBe(404);
    expect((await change({ date: '2027-01-14' })).body.error).toBe('That’s too close to the payment on 2027-01-18 to tell them apart');
    // November's came late, close to where this one would go.
    await arrive('nov', 300000, '2026-11-25');
    expect((await change({ date: '2026-12-02' })).body.error).toBe('A payment has already arrived around that date');
    await arrive('dec', 300000);
    expect((await change()).body.error).toBe('That payment has already been matched or dismissed');
    expect((await unchange()).status).toBe(400);
  });
});

describe('payments further ahead', () => {
  const between = (from: string, to: string) => t.call('GET', `/recurring/upcoming?from=${from}&to=${to}`);

  it('are listed between two days, and changed like any other', async () => {
    expect((await between('2026-12-14', '2027-02-18')).body.map((payment: { date: string }) => payment.date)).toEqual([
      DUE,
      '2027-01-18',
      '2027-02-18',
    ]);
    await change({ date: '2027-02-15' }, '2027-02-18');
    expect((await between('2027-02-01', '2027-02-28')).body).toMatchObject([{ date: '2027-02-15', due: '2027-02-18', amount: 440000 }]);
  });

  it('are refused for days the wrong way round, or too far apart', async () => {
    expect((await between('2027-01-02', '2027-01-01')).status).toBe(400);
    expect((await between('2027-01-02', '2032-01-01')).status).toBe(200);
    expect((await between('2027-01-02', '2032-01-02')).status).toBe(400);
  });
});

describe('when a changed payment arrives', () => {
  it('is recognised and split, the rest taking the difference, and only once', async () => {
    await change();
    await arrive('b1', 435000);
    const [first] = await transactions();
    expect(first).toMatchObject({ categoryId: 'split', categoryByHand: true, recurringId: pay });
    expect(parts(first)).toEqual([
      ['income', 295000],
      [expenses, 140000],
    ]);
    expect(await upcoming()).toEqual([]);
    expect(await summary()).toMatchObject({ nextDue: '2027-01-18' });

    // Another from them the same week isn't the one planned for.
    await arrive('b2', 435000, '2026-12-16');
    expect((await transactions()).map((transaction: { categoryId: string }) => transaction.categoryId)).toEqual(['income', 'split']);
  });

  it('is left alone when you chose its category, it can’t be split that way, or it’s another month’s', async () => {
    await change();
    await arrive('oct', 435000, '2026-10-18');
    await arrive('small', 140000, '2026-12-14');
    await arrive('mine', 435000, '2026-12-15', { categoryId: fun, categoryByHand: true });
    expect((await transactions()).map((transaction: { categoryId: string }) => transaction.categoryId)).toEqual([fun, 'income', 'income']);
  });

  it('is split when you match it yourself', async () => {
    await change({ date: '2026-12-13' });
    const other = (await t.call('POST', '/transactions', { accountId, payee: 'Payroll', amount: 435000, date: '2026-12-13' })).body.id;
    const path = `/recurring/${pay}/payments/2026-12-13`;
    expect((await t.call('GET', `${path}/options`)).body).toMatchObject([{ id: other }]);
    expect((await t.call('POST', path, { transactionId: other })).status).toBe(200);
    expect(parts((await transactions())[0])).toEqual([
      ['income', 295000],
      [expenses, 140000],
    ]);
  });
});

describe('deleting a category a planned split uses', () => {
  it('moves that part, or drops the split', async () => {
    await change();
    await t.call('DELETE', `/categories/${expenses}?moveTo=${fun}`);
    const moved = (await upcoming())[0].splits;
    expect(moved).toEqual([
      { categoryId: 'income', amount: 300000 },
      { categoryId: fun, amount: 140000 },
    ]);
    await t.call('DELETE', `/categories/${fun}`);
    expect((await upcoming())[0]).toMatchObject({ amount: 440000, splits: [] });
  });

  it('leaves other splits alone', async () => {
    await change();
    await t.call('DELETE', `/categories/${fun}`);
    expect((await upcoming())[0].splits).toHaveLength(2);
  });
});
