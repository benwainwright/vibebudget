import { describe, expect, it } from 'vitest';
import { seed, testApp } from '#test/support/splits-fixtures.ts';

const ordered = async () => {
  const seeded = await seed();
  await testApp.call('PUT', '/groups/order', { ids: [seeded.fun.id, seeded.bills.id] });
  return seeded;
};

const setTarget = ({ month, amount, id }: { month: string; amount: number | null; id: string }) =>
  testApp.call('PUT', `/budget/${month}/categories/${id}/target`, { amount });

const resetTarget = (month: string, id: string) =>
  testApp.call('DELETE', `/budget/${month}/categories/${id}/target`);

const firstLine = async (month: string) => {
  const { groups } = await testApp.call.body('GET', `/budget/${month}`);
  return groups[0]!.categories[0];
};

const changingTargets = async () => {
  const { games } = await ordered();
  await setTarget({ month: '2026-12', amount: 5000, id: games.id });
  await setTarget({ month: '2027-02', amount: 7000, id: games.id });
  await setTarget({ month: '2027-04', amount: null, id: games.id });
  return games.id;
};

describe('category set-up', () => {
  it('orders groups and categories', async () => {
    const { bills, fun, rent, power } = await seed();
    expect(rent).toMatchObject({ potId: null });
    expect(rent).not.toHaveProperty('target');
    expect(bills.potId).toBeNull();

    const order = await testApp.call.body('PUT', '/groups/order', { ids: [fun.id, bills.id] });
    expect(order.map((group) => group.name)).toEqual(['Fun', 'Bills']);
    const categories = await testApp.call.body('PUT', '/categories/order', {
      ids: [power.id, rent.id],
    });
    expect(
      categories
        .filter((category) => category.groupId === bills.id)
        .map((category) => category.name),
    ).toEqual(['Power', 'Rent']);
    expect(await testApp.call.error('PUT', '/categories/order', { ids: ['missing'] })).toBe(
      'Category missing not found',
    );
    expect(await testApp.call.status('PUT', '/groups/order', { ids: ['missing'] })).toBe(404);
  });

  it('gives categories and groups a pot', async () => {
    const { bills, games } = await seed();
    expect(
      await testApp.call.body('PATCH', `/categories/${games.id}`, { potId: 'pot_fun' }),
    ).toMatchObject({ potId: 'pot_fun' });
    expect(
      await testApp.call.body('PATCH', `/groups/${bills.id}`, { potId: 'pot_bills' }),
    ).toHaveProperty('potId', 'pot_bills');
  });

  it('stores targets, and refuses ones that make no sense', async () => {
    const { games, power } = await seed();
    expect(await setTarget({ month: '2026-12', amount: 5000, id: games.id })).toHaveProperty(
      'body',
      {
        categoryId: games.id,
        month: '2026-12',
        amount: 5000,
        kind: 'monthly',
        mode: 'refill',
        dueDate: null,
        repeat: true,
        every: 1,
        unit: 'month',
      },
    );
    expect(await setTarget({ month: '2026-12', amount: -1, id: games.id })).toHaveProperty(
      'status',
      400,
    );
    const once = { amount: 100, kind: 'custom', repeat: false };
    expect(
      await testApp.call.error('PUT', `/budget/2026-12/categories/${power.id}/target`, once),
    ).toContain('Choose when a target that doesn’t repeat is due');
    const weekly = {
      amount: 1000,
      kind: 'weekly',
      mode: 'add',
      dueDate: '2026-12-05',
      unit: 'week',
    };
    expect(
      await testApp.call.body('PUT', `/budget/2026-12/categories/${power.id}/target`, weekly),
    ).toMatchObject(weekly);
    const { groups } = await testApp.call.body('GET', '/budget/2026-12');
    const powerLine = groups
      .flatMap((group) => group.categories)
      .find((line) => line.id === power.id);
    expect(powerLine).toMatchObject({
      target: 4000,
      targetFunded: 0,
      targetRule: { kind: 'weekly', amount: 1000 },
    });
    expect(await setTarget({ month: '2026-12', amount: 1, id: 'missing' })).toHaveProperty(
      'status',
      404,
    );
  });

  it('carries a target on until a later month changes it', async () => {
    const id = await changingTargets();
    expect(await firstLine('2026-11')).toMatchObject({ target: null, targetSetHere: false });
    expect(await firstLine('2027-01')).toMatchObject({ target: 5000, targetSetHere: false });
    expect(await firstLine('2027-02')).toMatchObject({ target: 7000, targetSetHere: true });
    expect(await firstLine('2027-03')).toMatchObject({ target: 7000, targetSetHere: false });
    expect(await firstLine('2027-04')).toMatchObject({ target: null, targetSetHere: true });
    await setTarget({ month: '2027-02', amount: 6000, id });
    expect(await firstLine('2027-03')).toMatchObject({ target: 6000 });
  });

  it('puts a month’s target back to the one before it', async () => {
    const id = await changingTargets();
    expect(await firstLine('2027-02')).toMatchObject({ targetBefore: { amount: 5000 } });
    expect(await resetTarget('2027-02', id)).toHaveProperty('status', 200);
    expect(await firstLine('2027-02')).toMatchObject({
      target: 5000,
      targetSetHere: false,
      targetBefore: null,
    });
    expect(await resetTarget('2027-02', id)).toHaveProperty('status', 200);
    expect(await firstLine('2027-03')).toMatchObject({ target: 5000 });
    expect(await resetTarget('2027-04', id)).toHaveProperty('status', 200);
    expect(await firstLine('2027-04')).toMatchObject({ target: 5000 });
    expect(await resetTarget('2027-02', 'missing')).toHaveProperty('status', 404);
    const budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.groups.map((group) => group.name)).toEqual(['Fun', 'Bills']);
    expect(budget.groups[0]!.categories[0]).toMatchObject({ name: 'Games', target: 5000 });
  });
});
