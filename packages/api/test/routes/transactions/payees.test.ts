import { inTextOrder } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { is, monzoApp, seed } from '#test/support/payees-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';

const taggedPayees = async (
  spend: (
    payee: string,
    date?: string,
  ) => Promise<
    import('#test/support/call-api.ts').Answer<{
      id: string;
      accountId: string;
      date: import('@budget/core').IsoDate;
      amount: import('@budget/core').Minor;
      payee: string;
      originalPayee?: string;
      memo: string;
      memoByHand: boolean;
      note: string;
      tags: string[];
      categoryId: string | null;
      categoryByHand: boolean;
      source: 'manual' | 'bank';
      recurringId: string | null;
      splits: { categoryId: string; amount: import('@budget/core').Minor; payee: string; transferAccountId: string | null }[];
      transferAccountId: string | null;
      balance?: import('@budget/core').Minor;
      awaitingBank?: boolean;
      pendingImportId?: string;
    }>
  >,
) => {
  await spend('The Crown');
  await spend('Archies');
  await spend('Tesco');
  expect(await monzoApp.call.body('PUT', '/payees/tags', { payee: 'The Crown', tags: ['Bar', 'pub', 'bar'] })).toEqual({
    payee: 'The Crown',
    tags: ['bar', 'pub'],
  });
  await monzoApp.call('PUT', '/payees/tags', { payee: 'Archies', tags: ['bar'] });
  await monzoApp.call('PUT', '/payees/tags', { payee: 'Tesco', tags: ['shop'] });
  expect(await monzoApp.call.status('PUT', '/payees/tags', { payee: ' ', tags: [] })).toBe(400);
};

describe('payees', () => {
  it('suggests payees to merge, until told they aren’t the same', async () => {
    const { spend } = await seed();
    for (const payee of ['Tesco', 'Tesco', 'TESCO STORES 3321', 'Starbucks', 'Starbuks', 'Boots']) {
      await spend(payee);
    }
    const similar = async () => {
      const similar = await monzoApp.call.body('GET', '/payees/similar');
      return similar.map((group) => group.map((payee) => payee.name));
    };
    expect(await similar()).toEqual([
      ['Tesco', 'TESCO STORES 3321'],
      ['Starbucks', 'Starbuks'],
    ]);
    expect(await monzoApp.call.status('POST', '/payees/not-same', { payees: ['Starbucks', 'Starbuks', 'Starbucks'] })).toBe(200);
    expect(await similar()).toEqual([['Tesco', 'TESCO STORES 3321']]);
    await monzoApp.call('POST', '/payees/not-same', { payees: ['Tesco', 'TESCO STORES 3321'] });
    expect(await similar()).toEqual([]);
    expect(await monzoApp.call.status('POST', '/payees/not-same', { payees: ['Tesco'] })).toBe(400);

    for (const payee of ['Costa', 'COSTA COFFEE', 'Costa Rica Imports']) {
      await spend(payee);
    }
    expect(await similar()).toEqual([['Costa', 'COSTA COFFEE', 'Costa Rica Imports']]);
    await monzoApp.call('POST', '/payees/not-same', {
      payee: 'Costa Rica Imports',
      others: ['Costa', 'COSTA COFFEE', 'Costa Rica Imports'],
    });
    expect(await similar()).toEqual([['Costa', 'COSTA COFFEE']]);
  });

  it('lists payees in use, most used first', async () => {
    const { spend } = await seed();
    await spend('Tesco');
    await spend('Tesco', '2026-12-05');
    await spend('TESCO STORES');
    await spend('');
    await monzoApp.call('POST', '/rules', { name: 'Tesco', query: queryOf([is('TESCO STORES')]), payee: 'Tesco' });
    expect(await monzoApp.call.body('GET', '/payees')).toEqual([
      { name: 'Tesco', count: 2, lastDate: '2026-12-05', renamedFrom: 1, tags: [] },
      { name: 'TESCO STORES', count: 1, lastDate: '2026-12-01', renamedFrom: 0, tags: [] },
    ]);
  });

  it('remembers the category of a payee with quotes and backslashes in its name', async () => {
    const group = await monzoApp.call.body('POST', '/groups', { name: 'Spending' });
    const food = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Food' });
    const account = await monzoApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
    const payee = String.raw`the "corner" shop\cafe`;
    await monzoApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', payee, amount: -100, categoryId: food.id });
    expect([...(await monzoApp.repository.payees.payeeCategories([payee]))]).toEqual([[payee, food.id]]);
  });

  it('tags payees, which rules and searches find with payee.tag, and keeps the tags when payees merge', async () => {
    const { food, spend } = await seed();
    await taggedPayees(spend);
    const search = async (query: string) => {
      const { items } = await monzoApp.call.body('GET', `/transactions?q=${encodeURIComponent(query)}`);
      return (items as { payee: string }[]).map((tx) => tx.payee).toSorted(inTextOrder);
    };
    expect(await search('payee.tag = bar')).toEqual(['Archies', 'The Crown']);
    expect(await search('payee.tag != bar')).toEqual(['Tesco']);

    await monzoApp.call('POST', '/rules', { name: 'Bars', query: 'payee.tag = bar', categoryId: food });
    await monzoApp.call('POST', '/rules/apply');
    const { items: updatedItems } = await monzoApp.call.body('GET', '/transactions');
    const categorised = updatedItems as { payee: string; categoryId: string | null }[];
    expect(
      categorised
        .filter((tx) => tx.categoryId === food)
        .map((tx) => tx.payee)
        .toSorted(inTextOrder),
    ).toEqual(['Archies', 'The Crown']);

    await monzoApp.call('POST', '/payees/merge', { payees: ['The Crown', 'Tesco'], name: 'Archies', addRules: false });
    expect(await monzoApp.call.body('GET', '/payees')).toEqual([
      expect.objectContaining({ name: 'Archies', tags: ['bar', 'pub', 'shop'] }),
    ]);
    await monzoApp.call('POST', '/payees/merge', { payees: ['Archies'], name: 'Pub', addRules: false });
    await monzoApp.call('PUT', '/payees/tags', { payee: 'Pub', tags: [] });
    expect(await monzoApp.call.body('GET', '/payees')).toEqual([expect.objectContaining({ name: 'Pub', tags: [] })]);
  });
});
