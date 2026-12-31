import { INCOME_CATEGORY_ID as INCOME, compareText } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { anyText } from '#test/support/matchers.ts';
import { category, seeded, split, testApp } from '#test/support/review-fixes-fixtures.ts';

const addShop = ({
  accountId,
  date,
  amount,
  extra = {},
}: {
  accountId: string;
  date: string;
  amount: number;
  extra?: Record<string, unknown>;
}) => testApp.call('POST', '/transactions', { accountId, date, amount, payee: 'Shop', ...extra });

const threeMonths = async () => {
  const food = await category('Food');
  const fun = await category('Fun');
  await addShop({ accountId: seeded.current, date: '2026-10-05', amount: -3000, extra: { categoryId: food.id } });
  await addShop({ accountId: seeded.current, date: '2026-10-20', amount: 500, extra: { categoryId: food.id } });
  await addShop({ accountId: seeded.current, date: '2026-12-01', amount: -1000, extra: { categoryId: food.id } });
  await addShop({ accountId: seeded.current, date: '2026-12-31', amount: -700 });
  await addShop({ accountId: seeded.current, date: '2026-12-15', amount: 9000 });
  await addShop({ accountId: seeded.current, date: '2026-12-02', amount: 200_000, extra: { categoryId: INCOME } });
  await addShop({ accountId: seeded.current, date: '2026-12-03', amount: -5000, extra: { transferAccountId: seeded.cash } });
  await addShop({ accountId: seeded.savings, date: '2026-12-04', amount: -8000, extra: { categoryId: fun.id } });
  await addShop({ accountId: seeded.current, date: '2026-09-30', amount: -100, extra: { categoryId: food.id } });
  const { body: shared } = await addShop({ accountId: seeded.current, date: '2026-11-11', amount: -6000 });
  await split(shared.id, [
    { categoryId: food.id, amount: -2000 },
    { categoryId: fun.id, amount: -4000 },
  ]);
  return { food, fun };
};

const activity = async (kind: string, categories: string) =>
  await testApp.call.body('GET', `/reports/spending/activity?from=2026-12&to=2026-12&kind=${kind}&categories=${categories}`);

const addPayment = async ({
  date,
  amount,
  payee,
  extra = {},
}: {
  date: string;
  amount: number;
  payee: string;
  extra?: Record<string, unknown>;
}) => await testApp.call.body('POST', '/transactions', { accountId: seeded.current, date, amount, payee, ...extra });

const busyDecember = async () => {
  const food = await category('Food');
  const fun = await category('Fun');
  await addPayment({ date: '2026-12-05', amount: -3000, payee: 'Tesco', extra: { categoryId: food.id, memo: 'Weekly shop' } });
  await addPayment({ date: '2026-12-06', amount: 500, payee: 'Tesco', extra: { categoryId: food.id } });
  await addPayment({ date: '2026-12-07', amount: -900, payee: 'Cinema', extra: { categoryId: fun.id } });
  await addPayment({ date: '2026-12-07', amount: -700, payee: 'Corner shop' });
  await addPayment({ date: '2026-12-08', amount: 9000, payee: 'Someone' });
  await addPayment({ date: '2026-12-10', amount: -5000, payee: 'Savings', extra: { transferAccountId: seeded.cash } });
  await addPayment({ date: '2026-11-30', amount: -100, payee: 'Tesco', extra: { categoryId: food.id } });
  await addPayment({ date: '2026-12-09', amount: -100, payee: 'Off budget', extra: { categoryId: food.id, accountId: seeded.savings } });
  const shared = await addPayment({ date: '2026-12-11', amount: -6000, payee: 'Market' });
  await split(shared.id, [
    { categoryId: food.id, amount: -2000 },
    { categoryId: fun.id, amount: -4000, payee: 'Toy stall' },
  ]);
  const paid = await addPayment({ date: '2026-12-12', amount: 100_000, payee: 'Employer' });
  await split(paid.id, [
    { categoryId: INCOME, amount: 99_000 },
    { categoryId: food.id, amount: 1000, payee: 'Canteen' },
  ]);
  await testApp.call('POST', '/accounts', {
    name: 'New',
    type: 'current',
    onBudget: true,
    startingBalance: 5000,
    startingDate: '2026-12-03',
  });
  const lines = async (kind: string, categories: string) => {
    const activityResult = await activity(kind, categories);
    return activityResult.map((line) => [line.payee, line.amount]);
  };
  return { activity, food, lines, fun };
};

describe('spending report', () => {
  it('adds up spending by category and month, with income apart, leaving out transfers', async () => {
    const { food, fun } = await threeMonths();
    const report = await testApp.call.body('GET', '/reports/spending?from=2026-10&to=2026-12');
    expect(report.months).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(report.rows).toEqual<unknown>(
      expect.arrayContaining([
        { categoryId: food.id, amounts: [2500, 2000, 1000], total: 5500 },
        { categoryId: fun.id, amounts: [0, 4000, 0], total: 4000 },
        { categoryId: null, amounts: [0, 0, 700], total: 700 },
      ]),
    );
    expect(report.rows).toHaveLength(3);
    expect(report.income).toEqual<unknown>(
      expect.arrayContaining([
        { categoryId: INCOME, amounts: [0, 0, 200_000], total: 200_000 },
        { categoryId: null, amounts: [0, 0, 9000], total: 9000 },
      ]),
    );
    expect(report.income).toHaveLength(2);
  });

  it('reports on days as well as whole months', async () => {
    const { food } = await threeMonths();
    const days = await testApp.call.body('GET', '/reports/spending?from=2026-10-10&to=2026-12-01');
    expect(days.months).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(days.rows).toEqual<unknown>(expect.arrayContaining([{ categoryId: food.id, amounts: [-500, 2000, 1000], total: 2500 }]));
    expect(days.rows).toHaveLength(2);
  });

  it('refuses dates that make no sense', async () => {
    expect(await testApp.call.status('GET', '/reports/spending?from=2026-12&to=2026-10')).toBe(400);
    expect(await testApp.call.status('GET', '/reports/spending?from=2010-01&to=2026-12')).toBe(400);
    expect(await testApp.call.status('GET', '/reports/spending?from=2026-13&to=2026-12')).toBe(400);
    expect(await testApp.call.status('GET', '/reports/spending?from=2026-12-02&to=2026-12-01')).toBe(400);
  });

  it('lists the transactions behind its amounts, adding up to them', async () => {
    const { activity, food, lines, fun } = await busyDecember();
    const updatedActivityResult = await activity('spending', food.id);
    expect(updatedActivityResult.at(-1)).toEqual<unknown>({
      id: anyText,
      transactionId: anyText,
      date: '2026-12-05',
      payee: 'Tesco',
      memo: 'Weekly shop',
      account: 'Current',
      categoryId: food.id,
      amount: 3000,
    });
    expect(await lines('spending', food.id)).toEqual([
      ['Canteen', -1000],
      ['Market', 2000],
      ['Tesco', -500],
      ['Tesco', 3000],
    ]);
    expect(await lines('spending', `${fun.id},none`)).toEqual([
      ['Toy stall', 4000],
      ['Cinema', 900],
      ['Corner shop', 700],
    ]);
    expect(await lines('income', `${INCOME},none`)).toEqual([
      ['Employer', 99_000],
      ['Someone', 9000],
    ]);
  });

  it('lists what adds up to every row of the report', async () => {
    const { activity } = await busyDecember();
    const report = await testApp.call.body('GET', '/reports/spending?from=2026-12&to=2026-12');
    for (const [kind, rows] of [
      ['spending', report.rows],
      ['income', report.income],
    ] as const) {
      expect(rows.length).toBeGreaterThan(1);
      for (const row of rows) {
        const items = await activity(kind, row.categoryId ?? 'none');
        expect(items.reduce((total: number, item: { amount: number }) => total + item.amount, 0)).toBe(row.total);
      }
    }
  });

  it('keeps lines of the same day in a steady order', async () => {
    const { fun } = await busyDecember();
    await addPayment({ date: '2026-12-20', amount: -300, payee: 'Kiosk', extra: { categoryId: fun.id } });
    await addPayment({ date: '2026-12-20', amount: -300, payee: 'Kiosk', extra: { categoryId: fun.id } });
    const laterActivityResult = await activity('spending', fun.id);
    const kiosk = laterActivityResult.slice(0, 2).map((line) => line.id);
    expect(kiosk).toEqual([...kiosk].toSorted(compareText));
  });

  it('refuses a list without categories, or of an unknown kind', async () => {
    expect(await testApp.call.status('GET', '/reports/spending/activity?from=2026-12&to=2026-12&kind=spending')).toBe(400);
    expect(await testApp.call.status('GET', '/reports/spending/activity?from=2026-12&to=2026-12&kind=other&categories=none')).toBe(400);
    expect(await testApp.call.status('GET', '/reports/spending/activity?from=2026-12&to=2026-11&kind=spending&categories=none')).toBe(400);
  });

  it('adds up spending by payee, the most first, a split’s parts going to their own payees', async () => {
    const food = await category('Food');
    await addPayment({ date: '2026-11-05', amount: -3000, payee: 'Tesco', extra: { categoryId: food.id } });
    await addPayment({ date: '2026-12-05', amount: -1000, payee: 'Tesco', extra: { categoryId: food.id } });
    await addPayment({ date: '2026-12-06', amount: 500, payee: 'Tesco', extra: { categoryId: food.id } });
    await addPayment({ date: '2026-12-07', amount: -700, payee: 'Corner shop' });
    await addPayment({ date: '2026-12-07', amount: -2000, payee: 'Bakery', extra: { categoryId: food.id } });
    await addPayment({ date: '2026-12-08', amount: 9000, payee: 'Someone' });
    await addPayment({ date: '2026-12-09', amount: 200_000, payee: 'Employer', extra: { categoryId: INCOME } });
    await addPayment({ date: '2026-12-10', amount: -5000, payee: 'Savings', extra: { transferAccountId: seeded.cash } });
    await addPayment({ date: '2027-01-01', amount: -100, payee: 'Tesco', extra: { categoryId: food.id } });
    const shared = await addPayment({ date: '2026-12-11', amount: -6000, payee: 'Market' });
    await split(shared.id, [
      { categoryId: food.id, amount: -2000 },
      { categoryId: food.id, amount: -4000, payee: 'Cheese stall' },
    ]);

    const report = await testApp.call.body('GET', '/reports/payees?from=2026-11-01&to=2026-12-31');
    expect(report.months).toEqual(['2026-11', '2026-12']);
    expect(report.rows).toEqual([
      { payee: 'Cheese stall', amounts: [0, 4000], total: 4000, count: 1 },
      { payee: 'Tesco', amounts: [3000, 500], total: 3500, count: 3 },
      { payee: 'Bakery', amounts: [0, 2000], total: 2000, count: 1 },
      { payee: 'Market', amounts: [0, 2000], total: 2000, count: 1 },
      { payee: 'Corner shop', amounts: [0, 700], total: 700, count: 1 },
    ]);
    expect(await testApp.call.status('GET', '/reports/payees?from=2026-12&to=2026-11')).toBe(400);
  });
});

describe('balance report', () => {
  it('says what every account held at the end of each month, on and off the budget', async () => {
    await addPayment({ date: '2026-09-10', amount: 50_000, payee: 'Employer' });
    await addPayment({ date: '2026-10-31', amount: -3000, payee: 'Tesco' });
    await addPayment({ date: '2026-12-01', amount: -500, payee: 'Tesco' });
    await addPayment({ date: '2026-11-15', amount: 20_000, payee: 'Interest', extra: { accountId: seeded.savings } });
    expect(await testApp.call.body('GET', '/reports/balances?from=2026-10&to=2026-12')).toEqual({
      months: ['2026-10', '2026-11', '2026-12'],
      accounts: [
        { accountId: seeded.current, name: 'Current', balances: [47_000, 47_000, 46_500] },
        { accountId: seeded.savings, name: 'Savings', balances: [0, 20_000, 20_000] },
      ],
    });
  });

  it('stops at the last day asked for, and leaves out accounts that held nothing', async () => {
    await addPayment({ date: '2026-12-01', amount: 1000, payee: 'Gift' });
    await addPayment({ date: '2026-12-20', amount: 500, payee: 'Gift' });
    const { accounts } = await testApp.call.body('GET', '/reports/balances?from=2026-12-01&to=2026-12-10');
    expect(accounts.map(({ balances }) => balances)).toEqual([[1000]]);
    expect(await testApp.call.status('GET', '/reports/balances?from=2026-12&to=2026-11')).toBe(400);
  });
});
