import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;
let accountId: string;
let expenses: string;
let fun: string;
let pay: string;

const DUE = '2026-12-18';
beforeEach(async () => {
  testApp = await createTestApp();
  accountId = (await testApp.call('POST', '/accounts', { name: 'Current', type: 'current' })).body.id;
  const group = (await testApp.call('POST', '/groups', { name: 'All' })).body;
  expenses = (await testApp.call('POST', '/categories', { groupId: group.id, name: 'Expenses' })).body.id;
  fun = (await testApp.call('POST', '/categories', { groupId: group.id, name: 'Fun' })).body.id;
  pay = (
    await testApp.call('POST', '/recurring', {
      name: 'Salary',
      frequency: 'monthly',
      amount: 300_000,
      anchorDate: DUE,
      categoryId: 'income',
      isSalary: true,
      query: 'payee ~ acme and amount >= 2700 and amount <= 3300',
    })
  ).body.id;
});
afterEach(async () => {
  await testApp.close();
});

const planned = () => ({
  date: '2026-12-15',
  amount: 440_000,
  splits: [
    { categoryId: 'income', amount: 300_000 },
    { categoryId: expenses, amount: 140_000 },
  ],
});
const change = ({ fields = {}, due = DUE, id = pay }: { fields?: Record<string, unknown>; due?: string; id?: string } = {}) =>
  testApp.call('PUT', `/recurring/${id}/changes/${due}`, { ...planned(), ...fields });
const unchange = (due = DUE) => testApp.call('DELETE', `/recurring/${pay}/changes/${due}`);
const summary = async () => (await testApp.call('GET', '/recurring')).body[0];
const upcoming = async () => (await testApp.call('GET', '/dashboard')).body.upcoming;
const transactions = async () => (await testApp.call('GET', '/transactions')).body.items;
const arrive = ({
  importId,
  amount,
  date = '2026-12-15',
  extra = {},
}: {
  importId: string;
  amount: number;
  date?: string;
  extra?: Record<string, unknown>;
}) =>
  testApp.repository.imports.importNew(accountId, [
    { importId, date, amount, payee: 'ACME LTD', memo: '', categoryId: 'income', recurringId: pay, ...extra },
  ]);
const parts = (transaction: { splits: { categoryId: string; amount: number }[] }) =>
  transaction.splits.map((part) => [part.categoryId, part.amount]);

describe('changing one payment', () => {
  it('changes that one, and can be put back', async () => {
    expect((await change()).status).toBe(200);
    expect(await upcoming()).toMatchObject([{ date: '2026-12-15', due: DUE, amount: 440_000, splits: planned().splits }]);
    expect(await summary()).toMatchObject({ nextDue: '2026-12-15', next: { due: DUE, usual: { amount: 300_000 } } });
    await change({ fields: { date: '2026-12-16', amount: 310_000, splits: [] } });
    expect(await upcoming()).toMatchObject([{ date: '2026-12-16', amount: 310_000, splits: [] }]);
    expect((await unchange()).status).toBe(200);
    expect(await upcoming()).toMatchObject([{ date: DUE, amount: 300_000 }]);
  });

  it('refuses one that isn’t scheduled, is settled, or would run into another', async () => {
    expect((await change({ fields: {}, due: '2026-12-19' })).body.error).toBe('Salary has no payment on that date');
    expect((await change({ fields: {}, due: DUE, id: 'missing' })).status).toBe(404);
    expect((await change({ fields: { splits: [planned().splits[0], { categoryId: 'missing', amount: 140_000 }] } })).status).toBe(404);
    expect((await change({ fields: { date: '2027-01-14' } })).body.error).toBe(
      'That’s too close to the payment on 2027-01-18 to tell them apart',
    );
    await arrive({ importId: 'nov', amount: 300_000, date: '2026-11-25' });
    expect((await change({ fields: { date: '2026-12-02' } })).body.error).toBe('A payment has already arrived around that date');
    await arrive({ importId: 'dec', amount: 300_000 });
    expect((await change()).body.error).toBe('That payment has already been matched or dismissed');
    expect((await unchange()).status).toBe(400);
  });
});

const between = (from: string, to: string) => testApp.call('GET', `/recurring/upcoming?from=${from}&to=${to}`);

describe('payments further ahead', () => {
  it('are listed between two days, and changed like any other', async () => {
    expect((await between('2026-12-14', '2027-02-18')).body.map((payment: { date: string }) => payment.date)).toEqual([
      DUE,
      '2027-01-18',
      '2027-02-18',
    ]);
    await change({ fields: { date: '2027-02-15' }, due: '2027-02-18' });
    expect((await between('2027-02-01', '2027-02-28')).body).toMatchObject([{ date: '2027-02-15', due: '2027-02-18', amount: 440_000 }]);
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
    await arrive({ importId: 'b1', amount: 435_000 });
    const [first] = await transactions();
    expect(first).toMatchObject({ categoryId: 'split', categoryByHand: true, recurringId: pay });
    expect(parts(first)).toEqual([
      ['income', 295_000],
      [expenses, 140_000],
    ]);
    expect(await upcoming()).toEqual([]);
    expect(await summary()).toMatchObject({ nextDue: '2027-01-18' });

    await arrive({ importId: 'b2', amount: 435_000, date: '2026-12-16' });
    expect((await transactions()).map((transaction: { categoryId: string }) => transaction.categoryId)).toEqual(['income', 'split']);
  });

  it('is left alone when you chose its category, it can’t be split that way, or it’s another month’s', async () => {
    await change();
    await arrive({ importId: 'oct', amount: 435_000, date: '2026-10-18' });
    await arrive({ importId: 'small', amount: 140_000, date: '2026-12-14' });
    await arrive({ importId: 'mine', amount: 435_000, date: '2026-12-15', extra: { categoryId: fun, categoryByHand: true } });
    expect((await transactions()).map((transaction: { categoryId: string }) => transaction.categoryId)).toEqual([fun, 'income', 'income']);
  });

  it('is split when you match it yourself', async () => {
    await change({ fields: { date: '2026-12-13' } });
    const other = (await testApp.call('POST', '/transactions', { accountId, payee: 'Payroll', amount: 435_000, date: '2026-12-13' })).body
      .id;
    const path = `/recurring/${pay}/payments/2026-12-13`;
    expect((await testApp.call('GET', `${path}/options`)).body).toMatchObject([{ id: other }]);
    expect((await testApp.call('POST', path, { transactionId: other })).status).toBe(200);
    expect(parts((await transactions())[0])).toEqual([
      ['income', 295_000],
      [expenses, 140_000],
    ]);
  });
});

describe('deleting a category a planned split uses', () => {
  it('moves that part, or drops the split', async () => {
    await change();
    await testApp.call('DELETE', `/categories/${expenses}?moveTo=${fun}`);
    const moved = (await upcoming())[0].splits;
    expect(moved).toEqual([
      { categoryId: 'income', amount: 300_000 },
      { categoryId: fun, amount: 140_000 },
    ]);
    await testApp.call('DELETE', `/categories/${fun}`);
    expect((await upcoming())[0]).toMatchObject({ amount: 440_000, splits: [] });
  });

  it('leaves other splits alone', async () => {
    await change();
    await testApp.call('DELETE', `/categories/${fun}`);
    expect((await upcoming())[0].splits).toHaveLength(2);
  });
});
