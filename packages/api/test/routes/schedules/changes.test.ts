import { describe, expect, it } from 'vitest';
import { errorIn } from '#test/support/call-api.ts';
import { perTest } from '#test/support/per-test.ts';
import { createTestApp } from '#test/support/test-app.ts';

const DUE = '2026-12-18';
const testApp = perTest(() => createTestApp());

const seeded = perTest(async () => {
  const account = await testApp.call.body('POST', '/accounts', {
    name: 'Current',
    type: 'current',
  });
  const accountId = account.id;
  const group = await testApp.call.body('POST', '/groups', { name: 'All' });
  const category = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Expenses',
  });
  const expenses = category.id;
  const updatedCategory = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Fun',
  });
  const fun = updatedCategory.id;
  const recurring = await testApp.call.body('POST', '/recurring', {
    name: 'Salary',
    frequency: 'monthly',
    amount: 300_000,
    anchorDate: DUE,
    categoryId: 'income',
    isSalary: true,
    query: 'payee ~ acme and amount >= 2700 and amount <= 3300',
  });
  const pay = recurring.id;
  return { accountId, expenses, fun, pay };
});

const planned = () => ({
  date: '2026-12-15',
  amount: 440_000,
  splits: [
    { categoryId: 'income', amount: 300_000 },
    { categoryId: seeded.expenses, amount: 140_000 },
  ],
});
const change = ({
  fields = {},
  due = DUE,
  id = seeded.pay,
}: { fields?: Record<string, unknown>; due?: string; id?: string } = {}) =>
  testApp.call('PUT', `/recurring/${id}/changes/${due}`, { ...planned(), ...fields });
const unchange = () => testApp.call('DELETE', `/recurring/${seeded.pay}/changes/${DUE}`);
const summary = async () => {
  const recurring = await testApp.call.body('GET', '/recurring');
  return recurring[0];
};
const upcoming = async () => {
  const { upcoming } = await testApp.call.body('GET', '/dashboard');
  return upcoming;
};
const transactions = async () => {
  const { items } = await testApp.call.body('GET', '/transactions');
  return items;
};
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
  testApp.repository.imports.importNew(seeded.accountId, [
    {
      importId,
      date,
      amount,
      payee: 'ACME LTD',
      memo: '',
      categoryId: 'income',
      recurringId: seeded.pay,
      ...extra,
    },
  ]);
const parts = (transaction: { splits: { categoryId: string; amount: number }[] }) =>
  transaction.splits.map((part) => [part.categoryId, part.amount]);

describe('changing one payment', () => {
  it('changes that one, and can be put back', async () => {
    expect(await change()).toHaveProperty('status', 200);
    expect(await upcoming()).toMatchObject([
      { date: '2026-12-15', due: DUE, amount: 440_000, splits: planned().splits },
    ]);
    expect(await summary()).toMatchObject({
      nextDue: '2026-12-15',
      next: { due: DUE, usual: { amount: 300_000 } },
    });
    await change({ fields: { date: '2026-12-16', amount: 310_000, splits: [] } });
    expect(await upcoming()).toMatchObject([{ date: '2026-12-16', amount: 310_000, splits: [] }]);
    expect(await unchange()).toHaveProperty('status', 200);
    expect(await upcoming()).toMatchObject([{ date: DUE, amount: 300_000 }]);
  });

  it('refuses one that isn’t scheduled, is settled, or would run into another', async () => {
    expect(errorIn(await change({ fields: {}, due: '2026-12-19' }))).toBe(
      'Salary has no payment on that date',
    );
    expect(await change({ fields: {}, due: DUE, id: 'missing' })).toHaveProperty('status', 404);
    expect(
      await change({
        fields: { splits: [planned().splits[0], { categoryId: 'missing', amount: 140_000 }] },
      }),
    ).toHaveProperty('status', 404);
    expect(errorIn(await change({ fields: { date: '2027-01-14' } }))).toBe(
      'That’s too close to the payment on 2027-01-18 to tell them apart',
    );
    await arrive({ importId: 'nov', amount: 300_000, date: '2026-11-25' });
    expect(errorIn(await change({ fields: { date: '2026-12-02' } }))).toBe(
      'A payment has already arrived around that date',
    );
    await arrive({ importId: 'dec', amount: 300_000 });
    expect(errorIn(await change())).toBe('That payment has already been matched or dismissed');
    expect(await unchange()).toHaveProperty('status', 400);
  });
});

const between = (from: string, to: string) =>
  testApp.call('GET', `/recurring/upcoming?from=${from}&to=${to}`);

describe('payments further ahead', () => {
  it('are listed between two days, and changed like any other', async () => {
    const { body } = await between('2026-12-14', '2027-02-18');
    expect(body.map((payment) => payment.date)).toEqual([DUE, '2027-01-18', '2027-02-18']);
    await change({ fields: { date: '2027-02-15' }, due: '2027-02-18' });
    const { body: updatedBody } = await between('2027-02-01', '2027-02-28');
    expect(updatedBody).toMatchObject([{ date: '2027-02-15', due: '2027-02-18', amount: 440_000 }]);
  });

  it('are refused for days the wrong way round, or too far apart', async () => {
    expect(await between('2027-01-02', '2027-01-01')).toHaveProperty('status', 400);
    expect(await between('2027-01-02', '2032-01-01')).toHaveProperty('status', 200);
    expect(await between('2027-01-02', '2032-01-02')).toHaveProperty('status', 400);
  });
});

describe('when a changed payment arrives', () => {
  it('is recognised and split, the rest taking the difference, and only once', async () => {
    await change();
    await arrive({ importId: 'b1', amount: 435_000 });
    const [first] = await transactions();
    expect(first).toMatchObject({
      categoryId: 'split',
      categoryByHand: true,
      recurringId: seeded.pay,
    });
    expect(parts(first!)).toEqual([
      ['income', 295_000],
      [seeded.expenses, 140_000],
    ]);
    expect(await upcoming()).toEqual([]);
    expect(await summary()).toMatchObject({ nextDue: '2027-01-18' });

    await arrive({ importId: 'b2', amount: 435_000, date: '2026-12-16' });
    const transactionsResult = await transactions();
    expect(transactionsResult.map((transaction) => transaction.categoryId)).toEqual([
      'income',
      'split',
    ]);
  });

  it('is left alone when you chose its category, it can’t be split that way, or it’s another month’s', async () => {
    await change();
    await arrive({ importId: 'oct', amount: 435_000, date: '2026-10-18' });
    await arrive({ importId: 'small', amount: 140_000, date: '2026-12-14' });
    await arrive({
      importId: 'mine',
      amount: 435_000,
      date: '2026-12-15',
      extra: { categoryId: seeded.fun, categoryByHand: true },
    });
    const transactionsResult = await transactions();
    expect(transactionsResult.map((transaction) => transaction.categoryId)).toEqual([
      seeded.fun,
      'income',
      'income',
    ]);
  });

  it('is split when you match it yourself', async () => {
    await change({ fields: { date: '2026-12-13' } });
    const { id: other } = await testApp.call.body('POST', '/transactions', {
      accountId: seeded.accountId,
      payee: 'Payroll',
      amount: 435_000,
      date: '2026-12-13',
    });
    const path = `/recurring/${seeded.pay}/payments/2026-12-13`;
    expect(await testApp.call.body('GET', `${path}/options`)).toMatchObject([{ id: other }]);
    expect(await testApp.call.status('POST', path, { transactionId: other })).toBe(200);
    const [first] = await transactions();
    expect(parts(first!)).toEqual([
      ['income', 295_000],
      [seeded.expenses, 140_000],
    ]);
  });
});

describe('deleting a category a planned split uses', () => {
  it('moves that part, or drops the split', async () => {
    await change();
    await testApp.call('DELETE', `/categories/${seeded.expenses}?moveTo=${seeded.fun}`);
    const [first] = await upcoming();
    const moved = first!.splits;
    expect(moved).toEqual([
      { categoryId: 'income', amount: 300_000 },
      { categoryId: seeded.fun, amount: 140_000 },
    ]);
    await testApp.call('DELETE', `/categories/${seeded.fun}`);
    const [updatedFirst] = await upcoming();
    expect(updatedFirst).toMatchObject({ amount: 440_000, splits: [] });
  });

  it('leaves other splits alone', async () => {
    await change();
    await testApp.call('DELETE', `/categories/${seeded.fun}`);
    expect(await upcoming()).toHaveProperty('[0].splits.length', 2);
  });
});
