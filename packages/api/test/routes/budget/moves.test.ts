import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';
import { errorIn } from '#test/support/call-api.ts';

describe('budget', () => {
  it('moves money between categories', async () => {
    const { rent, games } = await seedBudget();
    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 100_000 });
    const moved = await testApp.call('POST', '/budget/2026-12/move', {
      fromCategoryId: rent.id,
      toCategoryId: games.id,
      amount: 2500,
    });
    expect(moved.status).toBe(200);
    const budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.groups[0]!.categories[0]!.assigned).toBe(97_500);
    expect(budget.groups[1]!.categories[0]!.assigned).toBe(2500);
  });

  it('puts a month’s assigned money back in Ready to Assign', async () => {
    const { rent, power } = await seedBudget();
    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 100_000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 5000 });
    await testApp.call('PUT', `/budget/2027-01/categories/${rent.id}`, { amount: 1000 });
    expect(await testApp.call.status('POST', '/budget/2026-12/reset')).toBe(200);
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('assigned', 0);
    expect(await testApp.call.body('GET', '/budget/2027-01')).toHaveProperty('assigned', 1000);
  });

  it('leaves nothing available: unspent money goes back to Ready to Assign, and overspending comes out of it', async () => {
    const { rent, power, account } = await seedBudget();
    await testApp.call('PUT', `/budget/2026-11/categories/${power.id}`, { amount: 2000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 100_000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 5000 });
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-05',
      amount: -30_000,
      payee: 'Landlord',
      categoryId: rent.id,
    });
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-06',
      amount: -9000,
      payee: 'Power Co',
      categoryId: power.id,
    });
    const before = await testApp.call.body('GET', '/budget/2026-12');
    expect(await testApp.call.status('POST', '/budget/2026-12/reset-available')).toBe(200);
    const after = await testApp.call.body('GET', '/budget/2026-12');
    const lines = after.groups.flatMap((group) => group.categories);
    expect(lines.find((line) => line.name === 'Rent')).toMatchObject({ assigned: 30_000, available: 0 });
    expect(lines.find((line) => line.name === 'Power')).toMatchObject({ assigned: 7000, available: 0 });
    expect(after.available).toBe(0);
    expect(after.readyToAssign).toBe(before.readyToAssign + 70_000 - 2000);
    const next = await testApp.call.body('GET', '/budget/2027-01');
    expect(next).toMatchObject({ overspentLastMonth: 0, readyToAssign: after.readyToAssign });
  });

  it('takes back money budgeted ahead, so auto budget can follow changed targets in every month', async () => {
    const { rent, power } = await seedBudget();
    const months = ['2026-12', '2027-01', '2027-02'];
    const setTarget = (id: string, amount: number) => testApp.call('PUT', `/budget/2026-12/categories/${id}/target`, { amount });
    await setTarget(rent.id, 5000);
    for (const month of months) {
      await testApp.call('PUT', `/budget/${month}/categories/${rent.id}`, { amount: 5000 });
    }
    const before = await testApp.call.body('GET', '/budget/2026-12');
    await setTarget(rent.id, 2000);
    await setTarget(power.id, 3000);
    expect(await testApp.call.status('POST', '/budget/2026-12/reset-onwards')).toBe(200);
    const emptied = await testApp.call.body('GET', '/budget/2026-12');
    expect(emptied.readyToAssign).toBe(before.readyToAssign + 15_000);
    for (const month of months) {
      expect(await testApp.call.body('GET', `/budget/${month}`)).toMatchObject({ assigned: 0, available: 0 });
    }
    await testApp.call('POST', '/budget/auto');
    const after = await testApp.call.body('GET', '/budget/2026-12');
    expect(after.groups[0]!.categories.map(({ assigned }) => assigned)).toEqual([2000, 3000]);
  });

  it('keeps what was given up in later months when it takes their money back', async () => {
    const { rent, games } = await seedBudget();
    await testApp.call('PUT', `/budget/2027-01/categories/${rent.id}/target`, { amount: 1000 });
    await testApp.call('PUT', `/budget/2027-01/categories/${rent.id}`, { amount: 1000 });
    await testApp.call('POST', '/budget/2027-01/move', { fromCategoryId: rent.id, toCategoryId: games.id, amount: 400 });
    await testApp.call('POST', '/budget/2026-12/reset-onwards');
    expect(await testApp.repository.targets.listGivenUp()).toMatchObject([{ month: '2027-01', categoryId: rent.id, amount: 400 }]);
  });

  it('empties only the categories asked for', async () => {
    const { rent, power } = await seedBudget();
    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 100_000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 5000 });
    expect(await testApp.call.status('POST', '/budget/2026-12/reset-available', { categoryIds: [power.id] })).toBe(200);
    const after = await testApp.call.body('GET', '/budget/2026-12');
    expect(after.groups[0]!.categories.map(({ available }) => available)).toEqual([100_000, 0]);
    expect(await testApp.call.status('POST', '/budget/2026-12/reset-available', { categoryIds: [] })).toBe(400);
  });

  it('takes back only what the categories asked for have beyond their targets, this month', async () => {
    const { rent, power, games } = await seedBudget();
    const target = { kind: 'monthly', mode: 'refill', amount: 3000, dueDate: null, repeat: true, every: 1, unit: 'month' };
    for (const { id } of [rent, power, games]) {
      await testApp.call('PUT', `/budget/2026-12/categories/${id}/target`, target);
    }
    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 5000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 1000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${games.id}`, { amount: 9000 });
    const before = await testApp.call.body('GET', '/budget/2026-12');
    expect(before.groups.flatMap((group) => group.categories.map(({ surplus }) => surplus))).toEqual([2000, -2000, 6000]);
    expect(await testApp.call.status('POST', '/budget/2026-12/reset-overfunded', { categoryIds: [rent.id, power.id] })).toBe(200);
    const after = await testApp.call.body('GET', '/budget/2026-12');
    expect(after.groups.flatMap((group) => group.categories.map(({ assigned }) => assigned))).toEqual([3000, 1000, 9000]);

    const later = await testApp.call('POST', '/budget/2027-01/reset-overfunded', {});
    expect(later.status).toBe(400);
    expect(errorIn(later)).toBe('Only this month’s overfunding can be reset');
  });

  it('takes back overfunding everywhere when no categories are named, but not from a target yet to start', async () => {
    const { rent, power } = await seedBudget();
    const target = { kind: 'monthly', mode: 'refill', amount: 3000, dueDate: null, repeat: true, every: 1, unit: 'month' };
    await testApp.call('PUT', `/budget/2027-02/categories/${power.id}/target`, target);
    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 5000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 1000 });
    expect(await testApp.call.status('POST', '/budget/2026-12/reset-overfunded', {})).toBe(200);
    const after = await testApp.call.body('GET', '/budget/2026-12');
    expect(after.groups[0]!.categories.map(({ assigned }) => assigned)).toEqual([0, 1000]);
  });

  it('moves money to and from Ready to Assign', async () => {
    const { rent } = await seedBudget();
    await testApp.call('POST', '/budget/2026-12/move', { fromCategoryId: INCOME_CATEGORY_ID, toCategoryId: rent.id, amount: 5000 });
    let budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.groups[0]!.categories[0]!.assigned).toBe(5000);
    expect(budget.readyToAssign).toBe(295_000);
    await testApp.call('POST', '/budget/2026-12/move', { fromCategoryId: rent.id, toCategoryId: INCOME_CATEGORY_ID, amount: 2000 });
    budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.readyToAssign).toBe(297_000);
    expect(
      await testApp.call.status('POST', '/budget/2026-12/move', { fromCategoryId: rent.id, toCategoryId: 'missing', amount: 100 }),
    ).toBe(404);
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('groups[0].categories[0].assigned', 3000);
    const tooMuch = await testApp.call('POST', '/budget/2026-12/move', {
      fromCategoryId: rent.id,
      toCategoryId: INCOME_CATEGORY_ID,
      amount: 5000,
    });
    expect(tooMuch).toMatchObject({ status: 400, body: { error: 'Rent only has £30.00 to move' } });
    const more = await testApp.call('POST', '/budget/2026-12/move', {
      fromCategoryId: INCOME_CATEGORY_ID,
      toCategoryId: rent.id,
      amount: 9_999_999,
    });
    expect(errorIn(more)).toBe('Ready to Assign only has £2,970.00 to move');
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('groups[0].categories[0].assigned', 3000);
  });
});
