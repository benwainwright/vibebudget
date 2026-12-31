import { INCOME_CATEGORY_ID, type RecurringInput } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { between, fuzzy, seed, testApp } from '#test/support/automation-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';

describe('recurring transactions', () => {
  it('links past matches, works out the next due date and filters transactions by it', async () => {
    const { rent, spend } = await seed();
    await spend('Landlord Ltd', -95_000, '2026-10-01');
    await spend('LANDLORD LTD', -95_000, '2026-11-01');
    const accounts = await testApp.call.body('GET', '/accounts');
    const existing = await testApp.call.body('POST', '/transactions', {
      accountId: accounts[0]!.id,
      date: '2026-12-01',
      payee: 'Landlord',
      amount: -95_000,
      categoryId: INCOME_CATEGORY_ID,
    });
    await spend('Landlord Ltd', -500, '2026-11-15');

    const created = await testApp.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      anchorDate: '2026-12-01',
      categoryId: rent,
      query: queryOf([fuzzy('landlord'), between(90_000, 100_000)]),
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Rent', matched: 3, lastDate: '2026-12-01', lastAmount: -95_000, nextDue: '2027-01-01' });

    const { items: linked } = await testApp.call.body('GET', `/transactions?q=${encodeURIComponent('schedule = Rent')}`);
    expect(linked).toHaveLength(3);
    expect(linked.find((tx) => tx.id === existing.id)!.categoryId).toBe(INCOME_CATEGORY_ID);
    expect(linked.filter((tx) => tx.categoryId === rent)).toHaveLength(2);

    const narrowed = await testApp.call('PATCH', `/recurring/${created.body.id}`, {
      query: queryOf([fuzzy('landlord'), { type: 'date', from: '2026-11-01', to: null }, between(90_000, null)]),
    });
    expect(narrowed.body).toMatchObject({ matched: 2, nextDue: '2027-01-01' });
    const renamed = await testApp.call('PATCH', `/recurring/${created.body.id}`, { name: 'Flat', frequency: 'quarterly' });
    expect(renamed.body).toMatchObject({ name: 'Flat', matched: 2, nextDue: '2027-03-01' });
    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('lists, reorders and deletes recurring transactions, keeping the transactions', async () => {
    const { spend } = await seed();
    await spend('Netflix', -1099);
    const netflix = await testApp.call.body('POST', '/recurring', {
      name: 'Netflix',
      frequency: 'monthly',
      anchorDate: '2026-12-05',
      query: queryOf([fuzzy('netflix')]),
    });
    const gym = await testApp.call.body('POST', '/recurring', {
      name: 'Gym',
      frequency: 'monthly',
      anchorDate: '2026-12-20',
      query: queryOf([fuzzy('gym')]),
    });
    expect(netflix).toMatchObject({ categoryId: null, matched: 1 });
    expect(gym).toMatchObject({ matched: 0, lastDate: null, lastAmount: null, nextDue: '2026-12-20' });
    const ordered = await testApp.call.body('PUT', '/recurring/order', { ids: [gym.id, netflix.id] });
    expect(ordered.map((series) => series.name)).toEqual(['Gym', 'Netflix']);
    expect(await testApp.call.status('DELETE', `/recurring/${netflix.id}`)).toBe(200);
    const { items } = await testApp.call.body('GET', '/transactions');
    expect(items[0]).toMatchObject({ payee: 'Netflix', recurringId: null });
    expect(await testApp.call.status('DELETE', `/recurring/${netflix.id}`)).toBe(404);
    expect(await testApp.call.status('PATCH', `/recurring/${netflix.id}`, { name: 'x' })).toBe(404);
    expect(await testApp.call.status('PUT', '/recurring/order', { ids: ['missing'] })).toBe(404);
  });
});

const readNames = async () => {
  const recurring = await testApp.call.body('GET', '/recurring');
  return recurring.map(({ name }) => name);
};

describe('adding a schedule with its place and payments', () => {
  const gym = { name: 'Gym', frequency: 'weekly', anchorDate: '2026-11-27', amount: -1000, query: queryOf([fuzzy('gym')]) };

  it('puts it before another, with its changed and dismissed payments', async () => {
    await testApp.call.body('POST', '/recurring', { ...gym, name: 'First' });
    const second = await testApp.call.body('POST', '/recurring', { ...gym, name: 'Second' });
    const changes = [{ due: '2027-01-01', date: '2027-01-02', amount: -900, splits: [] }];
    const added = await testApp.call('POST', '/recurring', { ...gym, before: second.id, changes, dismissed: '2026-12-11' });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ name: 'Gym', changes, settledByHand: { date: '2026-12-11', dismissed: true } });
    expect(await readNames()).toEqual(['First', 'Gym', 'Second']);
  });

  it('puts it last when the one it was before has gone', async () => {
    await testApp.call.body('POST', '/recurring', { ...gym, name: 'First' });
    await testApp.call.body('POST', '/recurring', { ...gym, before: 'gone' });
    expect(await readNames()).toEqual(['First', 'Gym']);
  });

  it('adds nothing when one of its payments can’t be changed', async () => {
    const changes = [{ due: '2027-01-03', date: '2027-01-04', amount: -900 }];
    expect(await testApp.call.status('POST', '/recurring', { ...gym, changes })).toBe(400);
    expect(await readNames()).toEqual([]);
  });
});

describe('a schedule’s date', () => {
  const dateless = { name: 'Gym', frequency: 'monthly', query: queryOf([fuzzy('gym')]) };

  it('is needed to add a schedule, and can’t be taken away', async () => {
    expect(await testApp.call.status('POST', '/recurring', dateless)).toBe(400);
    expect(await testApp.call.status('POST', '/recurring', { ...dateless, anchorDate: null })).toBe(400);
    const { id } = await testApp.call.body('POST', '/recurring', { ...dateless, anchorDate: '2026-12-11' });
    expect(await testApp.call.status('PATCH', `/recurring/${id}`, { anchorDate: null })).toBe(400);
    const recurring = await testApp.call.body('GET', '/recurring');
    expect(recurring[0]).toMatchObject({ anchorDate: '2026-12-11' });
  });

  it('can be given to one saved before it needed one, which can still be cancelled', async () => {
    const old = { ...dateless, categoryId: null, amount: null, anchorDate: null, nextDate: null, isSalary: false };
    const { id } = await testApp.repository.schedules.createRecurring(old as unknown as RecurringInput);
    expect(await testApp.call.body('GET', '/recurring')).toMatchObject([{ id, anchorDate: null }]);
    expect(await testApp.call.status('PATCH', `/recurring/${id}`, { query: `${dateless.query} and date <= 2027-03-01` })).toBe(200);
    expect(await testApp.call.body('PATCH', `/recurring/${id}`, { anchorDate: '2026-12-11' })).toMatchObject({ nextDue: '2026-12-11' });
  });
});
