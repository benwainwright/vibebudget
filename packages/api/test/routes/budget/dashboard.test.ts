import { compareText } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { anyList } from '#test/support/matchers.ts';
import { monzoApp, seed } from '#test/support/payees-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';
import { replacePending } from '#test/support/replace-pending.ts';

const contains = (value: string) => [{ type: 'text', field: 'payee', operator: 'contains', value }];

const mixedPayments = async ({ account, food }: { account: string; food: string }) => {
  const { id: house } = await monzoApp.call.body('POST', '/accounts', { name: 'House', type: 'savings', onBudget: false });
  const add = ({ payee, date, extra = {} }: { payee: string; date: string; extra?: Record<string, unknown> }) =>
    monzoApp.call('POST', '/transactions', { accountId: account, payee, date, amount: -100, ...extra });
  for (let day = 1; day <= 6; day++) {
    await add({ payee: `Shop ${String(day)}`, date: `2026-11-0${String(day)}` });
  }
  await add({ payee: 'Lunch', date: '2026-12-02', extra: { categoryId: food } });
  await add({ payee: 'Valuation', date: '2026-12-01', extra: { accountId: house, amount: 5000 } });
  await add({ payee: 'Moved', date: '2026-12-03', extra: { transferAccountId: house } });
  const { body } = await add({ payee: 'Both', date: '2026-12-01' });
  const both = body.id;
  await monzoApp.call('PUT', `/transactions/${both}/splits`, {
    splits: [
      { categoryId: food, amount: -60 },
      { categoryId: food, amount: -40 },
    ],
  });
  const payment = { date: '2026-12-02', amount: -300, memo: '' };
  await replacePending({ repository: monzoApp.repository, accountId: account }, [
    { ...payment, importId: 'p1', payee: 'Card shop' },
    { ...payment, importId: 'p0', payee: 'Old card shop', date: '2026-10-30' },
    { ...payment, importId: 'p2', payee: 'To the house', categoryId: 'transfer', transferAccountId: house },
  ]);
};

const short = async () => {
  const [{ billsAtRisk, billsDue, period }, december, january] = await Promise.all([
    monzoApp.call.body('GET', '/dashboard'),
    monzoApp.call.body('GET', '/budget/2026-12'),
    monzoApp.call.body('GET', '/budget/2027-01'),
  ]);
  expect(period).toMatchObject({ from: '2026-12-10', to: '2027-01-09' });
  const inMonth = [december, january].map((month) => month.groups[0]!.categories[0]!.billsShort);
  return [billsAtRisk.length, billsDue.length, ...inMonth];
};

const recent = async () => {
  const { recent } = await monzoApp.call.body('GET', '/dashboard');
  return recent.map((item) => [item.payee, item.categoryId]);
};

const recentNames = async () => {
  const recentResult = await recent();
  return recentResult.map(([payee]) => payee);
};

describe('dashboard', () => {
  it('pays a bill due next month, before the next pay day, from next month’s money', async () => {
    const { food } = await seed();
    await monzoApp.call('POST', '/recurring', {
      name: 'Pay',
      frequency: 'monthly',
      categoryId: null,
      query: 'payee = Acme',
      amount: 250_000,
      anchorDate: '2026-12-10',
      isSalary: true,
    });
    await monzoApp.call('POST', '/recurring', {
      name: 'Big shop',
      frequency: 'once',
      categoryId: food,
      query: 'payee = Bigshop',
      amount: -5000,
      anchorDate: '2027-01-05',
    });
    expect(await short()).toEqual([1, 1, 0, 5000]);
    await monzoApp.call('PUT', `/budget/2027-01/categories/${food}`, { amount: 5000 });
    expect(await short()).toEqual([0, 0, 0, 0]);
  });

  it('shows bills this pay period their categories cannot cover, and what is left to categorise', async () => {
    const { food, spend } = await seed();
    await spend('Unknown');
    await spend('Shop');
    await spend('Last month', '2026-11-20');
    const tracking = await monzoApp.call.body('POST', '/accounts', { name: 'House', type: 'savings', onBudget: false });
    await monzoApp.call('POST', '/transactions', { accountId: tracking.id, date: '2026-12-01', payee: 'Valuation', amount: 100 });
    await monzoApp.call('POST', '/recurring', {
      name: 'Pay',
      frequency: 'monthly',
      categoryId: null,
      query: queryOf(contains('acme')),
      amount: 250_000,
      anchorDate: '2026-11-28',
      isSalary: true,
    });
    await monzoApp.call('POST', '/recurring', {
      name: 'Big shop',
      frequency: 'monthly',
      categoryId: food,
      query: queryOf(contains('bigshop')),
      amount: -5000,
      anchorDate: '2026-12-20',
    });
    const dashboard = await monzoApp.call.body('GET', '/dashboard');
    expect(dashboard).toEqual<unknown>({
      period: { from: '2026-11-28', to: '2026-12-27', fromPay: true },
      billsAtRisk: [expect.objectContaining({ name: 'Food', needed: 5000, short: 5000 })],
      billsDue: [{ categoryId: food, needed: 5000, payments: [expect.objectContaining({ name: 'Big shop', date: '2026-12-20' })] }],
      paces: [],
      upcoming: [
        expect.objectContaining({ name: 'Pay', date: '2026-11-28', amount: 250_000, status: 'late' }),
        expect.objectContaining({ name: 'Big shop', date: '2026-12-20', amount: -5000, status: 'due' }),
      ],
      toCategorise: anyList,
      recent: anyList,
      month: '2026-12',
    });
    expect(dashboard.toCategorise.map((item) => item.payee).toSorted(compareText)).toEqual(['Shop', 'Unknown']);
    expect(dashboard.toCategorise[0]).toMatchObject({ pending: false, date: '2026-12-01', amount: -100, memo: '' });
  });

  it('says which categories are likely to run out, from everyday spending in whole and split payments', async () => {
    const { food } = await seed();
    const { call } = monzoApp;
    const { id: current } = await call.body('POST', '/accounts', { name: 'Current', type: 'current' });
    const buy = ({ date, amount, payee = 'Shop' }: { date: string; amount: number; payee?: string }) =>
      call.body('POST', '/transactions', { accountId: current, date, payee, amount, categoryId: food });
    await call('PUT', `/budget/2026-12/categories/${food}`, { amount: 30_000 });
    await buy({ date: '2026-12-02', amount: -9000, payee: 'Vegbox' });
    await call('POST', '/recurring', {
      name: 'Veg box',
      frequency: 'once',
      categoryId: food,
      query: 'payee = Vegbox',
      amount: -9000,
      anchorDate: '2026-12-02',
    });
    for (const date of ['2026-09-10', '2026-10-10', '2026-11-10', '2026-12-03', '2026-12-05', '2026-12-08']) {
      await buy({ date, amount: date < '2026-12' ? -18_000 : -4000 });
    }
    expect(await call.body('GET', '/dashboard')).toMatchObject({ paces: [] });
    const both = await buy({ date: '2026-12-09', amount: -3000 });
    await call('PUT', `/transactions/${both.id}/splits`, {
      splits: [
        { categoryId: food, amount: -2000 },
        { categoryId: food, amount: -1000 },
      ],
    });
    const { paces } = await call.body('GET', '/dashboard');
    expect(paces).toEqual([
      { categoryId: food, name: 'Food', left: 6000, isAfterBills: false, perDay: 352, short: 7700, runsOutOn: '2026-12-22' },
    ]);
  });

  it('lists the latest transactions in every account for the home page, without transfers', async () => {
    const { account, food } = await seed();
    expect(await recent()).toEqual([]);
    await mixedPayments({ account, food });
    expect(await recent()).toEqual([
      ['Card shop', null],
      ['Lunch', food],
      ['Both', 'split'],
      ['Valuation', null],
      ['Shop 6', null],
      ['Shop 5', null],
      ['Shop 4', null],
    ]);
    const { recent: updatedRecent } = await monzoApp.call.body('GET', '/dashboard');
    expect(updatedRecent[2]).toHaveProperty('splits.length', 2);
  });

  it('keeps older ones that still need a category', async () => {
    const { account, food } = await seed();
    await mixedPayments({ account, food });
    await monzoApp.call('PUT', `/budget/2026-11/categories/${food}`, { amount: 100 });
    const namesResult = await recentNames();
    expect(namesResult.slice(6)).toEqual(['Shop 4', 'Shop 3', 'Shop 2', 'Shop 1']);
    const { items } = await monzoApp.call.body('GET', '/transactions');
    const older = items.find((item) => item.payee === 'Shop 2');
    await monzoApp.call('PATCH', `/transactions/${older!.id}`, { categoryId: food });
    const updatedNamesResult = await recentNames();
    expect(updatedNamesResult.slice(6)).toEqual(['Shop 4', 'Shop 3', 'Shop 1']);
  });
});
