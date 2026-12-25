import { SPLIT_CATEGORY_ID, conditionsToQuery, type Condition } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

const queryOf = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;

beforeEach(async () => {
  testApp = await createTestApp();
});
afterEach(async () => {
  await testApp.close();
});

async function seed() {
  const bills = (await testApp.call('POST', '/groups', { name: 'Bills' })).body;
  const fun = (await testApp.call('POST', '/groups', { name: 'Fun' })).body;
  const category = async (groupId: string, name: string) => (await testApp.call('POST', '/categories', { groupId, name })).body;
  const rent = await category(bills.id, 'Rent');
  const power = await category(bills.id, 'Power');
  const games = await category(fun.id, 'Games');
  const account = (await testApp.call('POST', '/accounts', { name: 'Current', type: 'current' })).body;
  return { bills, fun, rent, power, games, account };
}

describe('category set-up', () => {
  it('orders groups and categories, and stores targets and pots', async () => {
    const { bills, fun, rent, power, games } = await seed();
    expect(rent).toMatchObject({ potId: null });
    expect(rent).not.toHaveProperty('target');
    expect(bills.potId).toBeNull();

    expect(
      (await testApp.call('PUT', '/groups/order', { ids: [fun.id, bills.id] })).body.map((group: { name: string }) => group.name),
    ).toEqual(['Fun', 'Bills']);
    const categories = (await testApp.call('PUT', '/categories/order', { ids: [power.id, rent.id] })).body;
    expect(
      categories
        .filter((category: { groupId: string }) => category.groupId === bills.id)
        .map((category: { name: string }) => category.name),
    ).toEqual(['Power', 'Rent']);
    expect((await testApp.call('PUT', '/categories/order', { ids: ['missing'] })).body).toEqual({ error: 'Category missing not found' });
    expect((await testApp.call('PUT', '/groups/order', { ids: ['missing'] })).status).toBe(404);

    expect((await testApp.call('PATCH', `/categories/${String(games.id)}`, { potId: 'pot_fun' })).body).toMatchObject({ potId: 'pot_fun' });
    const target = ({ month, amount, id = games.id }: { month: string; amount: number | null; id?: any }) =>
      testApp.call('PUT', `/budget/${month}/categories/${String(id)}/target`, { amount });
    expect((await target({ month: '2026-12', amount: 5000 })).body).toEqual({
      categoryId: games.id,
      month: '2026-12',
      amount: 5000,
      kind: 'monthly',
      mode: 'refill',
      dueDate: null,
      repeat: true,
      every: 1,
      unit: 'month',
    });
    expect((await target({ month: '2026-12', amount: -1 })).status).toBe(400);
    const once = { amount: 100, kind: 'custom', repeat: false };
    expect((await testApp.call('PUT', `/budget/2026-12/categories/${String(power.id)}/target`, once)).body.error.message).toContain(
      'Choose when a target that doesn’t repeat is due',
    );
    const weekly = { amount: 1000, kind: 'weekly', mode: 'add', dueDate: '2026-12-05', unit: 'week' };
    expect((await testApp.call('PUT', `/budget/2026-12/categories/${String(power.id)}/target`, weekly)).body).toMatchObject(weekly);
    const powerLine = (await testApp.call('GET', '/budget/2026-12')).body.groups
      .flatMap((group: { categories: { id: string }[] }) => group.categories)
      .find((line: { id: string }) => line.id === power.id);
    expect(powerLine).toMatchObject({ target: 4000, targetFunded: 0, targetRule: { kind: 'weekly', amount: 1000 } });
    expect((await target({ month: '2026-12', amount: 1, id: 'missing' })).status).toBe(404);
    await target({ month: '2027-02', amount: 7000 });
    await target({ month: '2027-04', amount: null });
    const line = async (month: string) => (await testApp.call('GET', `/budget/${month}`)).body.groups[0].categories[0];
    expect(await line('2026-11')).toMatchObject({ target: null, targetSetHere: false });
    expect(await line('2027-01')).toMatchObject({ target: 5000, targetSetHere: false });
    expect(await line('2027-02')).toMatchObject({ target: 7000, targetSetHere: true });
    expect(await line('2027-03')).toMatchObject({ target: 7000, targetSetHere: false });
    expect(await line('2027-04')).toMatchObject({ target: null, targetSetHere: true });
    await target({ month: '2027-02', amount: 6000 });
    expect(await line('2027-03')).toMatchObject({ target: 6000 });
    const reset = (month: string, id: string) => testApp.call('DELETE', `/budget/${month}/categories/${id}/target`);
    expect(await line('2027-02')).toMatchObject({ targetBefore: { amount: 5000 } });
    expect((await reset('2027-02', games.id)).status).toBe(200);
    expect(await line('2027-02')).toMatchObject({ target: 5000, targetSetHere: false, targetBefore: null });
    expect((await reset('2027-02', games.id)).status).toBe(200);
    expect(await line('2027-03')).toMatchObject({ target: 5000 });
    expect((await reset('2027-04', games.id)).status).toBe(200);
    expect(await line('2027-04')).toMatchObject({ target: 5000 });
    expect((await reset('2027-02', 'missing')).status).toBe(404);
    expect((await testApp.call('PATCH', `/groups/${String(bills.id)}`, { potId: 'pot_bills' })).body.potId).toBe('pot_bills');

    const budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.groups.map((group: { name: string }) => group.name)).toEqual(['Fun', 'Bills']);
    expect(budget.groups[0].categories[0]).toMatchObject({ name: 'Games', target: 5000 });
  });
});

describe('split transactions', () => {
  it('splits a transaction across categories, counting each part in the budget', async () => {
    const { rent, power, games, account } = await seed();
    const shop = (
      await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-02', amount: -10_000, payee: 'Supermarket' })
    ).body;
    expect(shop.splits).toEqual([]);

    const bad = await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1 },
        { categoryId: power.id, amount: -2 },
      ],
    });
    expect(bad.body).toEqual({ error: 'The parts of a split must add up to the transaction’s amount' });
    expect(
      (await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, { splits: [{ categoryId: rent.id, amount: -10_000 }] })).status,
    ).toBe(400);
    expect(
      (
        await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
          splits: [
            { categoryId: 'nope', amount: -5000 },
            { categoryId: power.id, amount: -5000 },
          ],
        })
      ).status,
    ).toBe(404);
    expect((await testApp.call('PUT', '/transactions/missing/splits', { splits: [] })).status).toBe(404);

    const split = await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
      splits: [
        { categoryId: power.id, amount: -6000 },
        { categoryId: games.id, amount: -4000 },
      ],
    });
    expect(split.body).toMatchObject({
      categoryId: SPLIT_CATEGORY_ID,
      splits: [
        { categoryId: power.id, amount: -6000 },
        { categoryId: games.id, amount: -4000 },
      ],
    });
    const listed = (await testApp.call('GET', '/transactions')).body.items;
    expect(listed.find((tx: { id: string }) => tx.id === shop.id).splits).toHaveLength(2);

    const budget = (await testApp.call('GET', '/budget/2026-12')).body;
    const activity = Object.fromEntries(
      budget.groups.flatMap((group: { categories: { name: string; activity: number }[] }) =>
        group.categories.map((category) => [category.name, category.activity]),
      ),
    );
    expect(activity).toMatchObject({ Power: -6000, Games: -4000, Rent: 0 });
    expect(budget.uncategorised).toBe(0);

    expect([...(await testApp.repository.payees.payeeCategories(['Supermarket'])).keys()]).not.toContain('supermarket');

    const single = (await testApp.call('PATCH', `/transactions/${String(shop.id)}`, { categoryId: rent.id })).body;
    expect(single).toMatchObject({ categoryId: rent.id, splits: [] });
    await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
      splits: [
        { categoryId: power.id, amount: -5000 },
        { categoryId: games.id, amount: -5000 },
      ],
    });
    const unsplit = (await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, { splits: [] })).body;
    expect(unsplit).toMatchObject({ categoryId: null, splits: [] });
  });

  it('keeps splits adding up when amounts change or categories go', async () => {
    const { rent, power, games, account } = await seed();
    const shop = (
      await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-02', amount: -10_000, payee: 'Supermarket' })
    ).body;
    const other = (await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-03', amount: -2000, payee: 'Cafe' }))
      .body;
    await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
      splits: [
        { categoryId: power.id, amount: -6000 },
        { categoryId: games.id, amount: -4000 },
      ],
    });
    await testApp.call('PUT', `/transactions/${String(other.id)}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1000 },
        { categoryId: power.id, amount: -1000 },
      ],
    });

    expect((await testApp.call('PATCH', `/transactions/${String(shop.id)}`, { amount: -9000 })).body).toEqual({
      error: 'Undo the split before changing the amount, so the parts still add up.',
    });
    expect((await testApp.call('PATCH', `/transactions/${String(shop.id)}`, { amount: -10_000, memo: 'weekly shop' })).status).toBe(200);
    expect((await testApp.call('PATCH', `/transactions/${String(other.id)}`, { amount: -3000, categoryId: rent.id })).body).toMatchObject({
      amount: -3000,
      splits: [],
    });
    expect((await testApp.call('PATCH', '/transactions/missing', { amount: 1 })).status).toBe(404);

    await testApp.call('DELETE', `/categories/${String(games.id)}`);
    const after = (await testApp.call('GET', '/transactions')).body.items.find((tx: { id: string }) => tx.id === shop.id);
    expect(after).toMatchObject({ categoryId: null, splits: [] });
    expect((await testApp.call('GET', '/budget/2026-12')).body.uncategorised).toBe(1);
  });
});

describe('scheduled transactions', () => {
  it('stores one-offs with a date, amounts and salary, and works out when each is due', async () => {
    const tax = await testApp.call('POST', '/recurring', {
      name: 'Car tax',
      frequency: 'once',
      anchorDate: '2027-03-01',
      amount: -19_000,
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'DVLA' }]),
    });
    expect(tax.body).toMatchObject({
      frequency: 'once',
      anchorDate: '2027-03-01',
      amount: -19_000,
      isSalary: false,
      nextDue: '2027-03-01',
    });
    expect(
      (await testApp.call('POST', '/recurring', { name: 'x', frequency: 'once', query: queryOf([{ type: 'account', accountId: 'a' }]) }))
        .status,
    ).toBe(400);

    const pay = (
      await testApp.call('POST', '/recurring', {
        name: 'Salary',
        frequency: 'monthly',
        anchorDate: '2026-11-28',
        amount: 300_000,
        isSalary: true,
        query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'ACME' }]),
      })
    ).body;
    expect(pay).toMatchObject({ isSalary: true, nextDue: '2026-11-28' });
    const edited = (await testApp.call('PATCH', `/recurring/${String(pay.id)}`, { anchorDate: '2026-12-28' })).body;
    expect(edited.nextDue).toBe('2026-12-28');
  });
});

describe('when budgeting starts', () => {
  it('folds history before the first budgeted month into what you started with', async () => {
    const { rent, account } = await seed();
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2024-12-01',
      amount: 5_000_000,
      payee: 'Savings',
      categoryId: 'income',
    });
    for (const month of ['2025-01', '2025-06', '2026-11', '2026-12']) {
      await testApp.call('POST', '/transactions', {
        accountId: account.id,
        date: `${month}-03`,
        amount: -100_000,
        payee: 'Landlord',
        categoryId: rent.id,
      });
    }
    await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-10-03', amount: -2500, payee: 'Old shop' });

    let budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.readyToAssign).toBe(5_000_000 - 300_000 - 2500);
    expect(budget.overspentLastMonth).toBe(0);
    expect(budget.uncategorised).toBe(0);
    expect(budget.groups[0].categories[0]).toMatchObject({ name: 'Rent', activity: -100_000, available: -100_000 });

    await testApp.call('PUT', `/budget/2027-01/categories/${String(rent.id)}`, { amount: 1000 });
    expect(await testApp.repository.assignments.budgetStart('2026-12-14')).toBe('2026-12');
    await testApp.call('PUT', `/budget/2026-11/categories/${String(rent.id)}`, { amount: 100_000 });
    expect(await testApp.repository.assignments.budgetStart('2026-12-14')).toBe('2026-11');
    budget = (await testApp.call('GET', '/budget/2026-11')).body;
    expect(budget.groups[0].categories[0]).toMatchObject({ name: 'Rent', activity: -100_000, available: 0 });
  });
});
