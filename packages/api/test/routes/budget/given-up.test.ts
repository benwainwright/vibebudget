import { INCOME_CATEGORY_ID, linesOf } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';

const MONTH = '/budget/2026-12';

async function seed() {
  const seeded = await seedBudget();
  const rent = `${MONTH}/categories/${seeded.rent.id}`;
  await testApp.call('PUT', `${rent}/target`, { amount: 10_000 });
  await testApp.call('PUT', rent, { amount: 10_000 });
  const line = async (month = '2026-12') => {
    const budget = await testApp.call.body('GET', `/budget/${month}`);
    return linesOf(budget).find(({ id }) => id === seeded.rent.id);
  };
  const move = ([fromCategoryId, toCategoryId]: [string, string], amount: number) =>
    testApp.call.status('POST', `${MONTH}/move`, { fromCategoryId, toCategoryId, amount });
  return { ...seeded, path: rent, line, move };
}

describe('money moved out of a target', () => {
  it('isn’t asked for again that month, so auto budget leaves it', async () => {
    const { rent, games, line, move } = await seed();
    expect(await move([rent.id, games.id], 3000)).toBe(200);
    expect(await line()).toMatchObject({ assigned: 7000, target: 7000, targetGivenUp: 3000 });
    expect(await line('2027-01')).toMatchObject({ target: 10_000, targetGivenUp: 0 });
    await testApp.call('POST', '/budget/auto');
    expect(await line()).toMatchObject({ assigned: 7000 });
    const file = await testApp.call.body('GET', '/export');
    expect(file.tables.givenUp).toEqual([{ categoryId: rent.id, month: '2026-12', amount: 3000 }]);
  });

  it('adds up over several moves, and counts one to Ready to Assign', async () => {
    const { rent, games, line, move } = await seed();
    await move([rent.id, games.id], 3000);
    await move([rent.id, INCOME_CATEGORY_ID], 1000);
    expect(await line()).toMatchObject({ target: 6000, targetGivenUp: 4000 });
  });

  it('is asked for again as it’s moved back or typed back in', async () => {
    const { rent, games, line, move, path } = await seed();
    await move([rent.id, games.id], 3000);
    await move([games.id, rent.id], 1000);
    expect(await line()).toMatchObject({ target: 8000, targetGivenUp: 2000 });
    await testApp.call('PUT', path, { amount: 5000 });
    expect(await line()).toMatchObject({ targetGivenUp: 2000 });
    await testApp.call('PUT', path, { amount: 5500 });
    expect(await line()).toMatchObject({ targetGivenUp: 1500 });
    await testApp.call('PUT', path, { amount: 10_000 });
    expect(await line()).toMatchObject({ target: 10_000, targetGivenUp: 0 });
  });

  it('is asked for again when told to, and auto budget puts it back', async () => {
    const { rent, games, line, move, path } = await seed();
    await move([rent.id, games.id], 3000);
    expect(await testApp.call.status('DELETE', `${path}/target/given-up`)).toBe(200);
    expect(await line()).toMatchObject({ target: 10_000, targetGivenUp: 0 });
    await testApp.call('POST', '/budget/auto');
    expect(await line()).toMatchObject({ assigned: 10_000 });
    expect(await testApp.call.status('DELETE', `${MONTH}/categories/nope/target/given-up`)).toBe(
      404,
    );
  });

  it('is forgotten once the target is changed or the month’s assigned money is reset, in that month only', async () => {
    const { rent, games, line, move, path } = await seed();
    await move([rent.id, games.id], 3000);
    await testApp.call('POST', '/budget/2027-01/reset');
    expect(await line()).toMatchObject({ targetGivenUp: 3000 });
    await testApp.call('PUT', `${path}/target`, { amount: 9000 });
    expect(await line()).toMatchObject({ target: 9000, targetGivenUp: 0 });
    await move([rent.id, games.id], 1000);
    expect(await line()).toMatchObject({ target: 8000, targetGivenUp: 1000 });
    await testApp.call('POST', `${MONTH}/reset`);
    expect(await line()).toMatchObject({ target: 9000, targetGivenUp: 0 });
  });

  it('is nothing for a category without a target, or typed down', async () => {
    const { rent, games, line, move, path } = await seed();
    await testApp.call('PUT', path, { amount: 4000 });
    expect(await line()).toMatchObject({ target: 10_000, targetGivenUp: 0 });
    await testApp.call('DELETE', `${path}/target`);
    await move([rent.id, games.id], 1000);
    expect(await line()).toMatchObject({ target: null, targetGivenUp: 0 });
  });
});
