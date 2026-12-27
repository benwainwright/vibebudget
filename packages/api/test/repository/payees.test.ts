import { eq } from 'drizzle-orm';
import { RULE_DOES_NOTHING } from '@budget/core';
import { describe, expect, it } from 'vitest';
import * as schema from '#src/db/schema.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { is, monzoApp, seed } from '#test/support/payees-fixtures.ts';
import { databaseOf } from '#test/support/repository.ts';
import { queryOf } from '#test/support/query-of.ts';

type Spend = Awaited<ReturnType<typeof seed>>['spend'];

const firstMerge = async () => {
  const merged = await monzoApp.call('POST', '/payees/merge', {
    payees: ['TESCO STORES 1', 'TESCO STORES 2', 'Tesco', ''],
    name: ' Tesco ',
  });
  expect(merged.status).toBe(200);
  expect(merged.body.renamed).toBe(2);
  expect(merged.body.rules).toEqual([
    expect.objectContaining({
      name: 'Rename to Tesco',
      query: 'payee in ["TESCO STORES 1", "TESCO STORES 2"]',
      payee: 'Tesco',
      categoryId: null,
    }),
  ]);
  const rules = await monzoApp.call.body('GET', '/rules');
  expect(rules.map((rule) => rule.name)).toEqual(['Rename to Tesco', 'Groceries']);
};

const mergeIntoTheSameRule = async (spend: Spend) => {
  await spend('TESCO EXPRESS');
  const again = await monzoApp.call('POST', '/payees/merge', {
    payees: ['TESCO EXPRESS', 'TESCO STORES 1'],
    name: 'Tesco',
  });
  expect(again.body.rules).toEqual([
    expect.objectContaining({
      query: 'payee in ["TESCO STORES 1", "TESCO STORES 2", "TESCO EXPRESS"]',
    }),
  ]);
  expect(await monzoApp.call.body('GET', '/rules')).toHaveLength(1);
  const [rule] = await monzoApp.call.body('GET', '/rules');
  await monzoApp.call('PATCH', `/rules/${rule!.id}`, { query: 'payee ~ tesco' });
  return rule;
};

const renameOf = async (payee: string) => {
  const { items } = await monzoApp.call.body('GET', '/transactions');
  const transaction = items.find((item) => item.payee === payee);
  return await monzoApp.call.body('GET', `/transactions/${transaction!.id}/category-explanation`);
};

describe('payees', () => {
  it('merges payees into one name, with rules for those to come', async () => {
    const { spend } = await seed();
    await spend('TESCO STORES 1');
    await spend('TESCO STORES 2');
    await spend('Tesco');
    const groceries = await monzoApp.call.body('POST', '/rules', {
      name: 'Groceries',
      query: 'payee = Tesco',
      payee: 'Tesco',
    });
    await firstMerge();
    await monzoApp.call('DELETE', `/rules/${groceries.id}`);
    expect(await monzoApp.call.body('GET', '/payees')).toEqual([
      expect.objectContaining({ name: 'Tesco', count: 3, renamedFrom: 1 }),
    ]);
    const rule = await mergeIntoTheSameRule(spend);
    expect(
      await monzoApp.call.body('POST', '/payees/merge', { payees: ['Lidl'], name: 'Tesco' }),
    ).toHaveProperty('rules', [
      expect.objectContaining({ name: 'Rename to Tesco', query: 'payee = Lidl' }),
    ]);
    expect(await monzoApp.call.body('GET', '/rules')).toHaveLength(2);
    await monzoApp.call('DELETE', `/rules/${rule!.id}`);
    expect(
      await monzoApp.call.body('POST', '/payees/merge', { payees: ['Aldi'], name: 'Tesco' }),
    ).toHaveProperty('rules', [expect.objectContaining({ query: 'payee in [Lidl, Aldi]' })]);

    expect(
      await monzoApp.call.body('POST', '/payees/merge', {
        payees: ['Tesco'],
        name: 'Tesco',
        addRules: false,
      }),
    ).toEqual({
      renamed: 0,
      rules: [],
    });
    expect(await monzoApp.call.status('POST', '/payees/merge', { payees: [], name: 'Tesco' })).toBe(
      400,
    );
    expect(
      await monzoApp.call.status('POST', '/payees/merge', { payees: ['Tesco'], name: '  ' }),
    ).toBe(400);
  });

  it('leaves a rule alone when its query can’t be read', async () => {
    const { spend } = await seed();
    await spend('LIDL 1');
    await monzoApp.call('POST', '/payees/merge', { payees: ['LIDL 1'], name: 'Lidl' });
    const [rule] = await monzoApp.call.body('GET', '/rules');
    await databaseOf(monzoApp.repository)
      .update(schema.rules)
      .set({ query: 'payee in [' })
      .where(eq(schema.rules.id, rule!.id));
    expect(
      await monzoApp.call.body('POST', '/payees/merge', { payees: ['LIDL 2'], name: 'Lidl' }),
    ).toHaveProperty('rules', [
      expect.objectContaining({ name: 'Rename to Lidl', query: 'payee = "LIDL 2"' }),
    ]);
    expect(await monzoApp.call.body('GET', '/rules')).toHaveLength(2);
  });

  it('keeps renaming payees merged earlier when the name they got is merged away', async () => {
    const { spend } = await seed();
    await spend('COFFEE 1');
    await spend('COFFEE 2');
    await monzoApp.call('POST', '/rules', {
      name: 'Mine',
      query: 'payee = Espresso',
      payee: 'Coffee',
    });
    await monzoApp.call('POST', '/rules', { name: 'Tea', query: 'payee = Tea', payee: 'Tea Room' });
    await monzoApp.call('POST', '/payees/merge', {
      payees: ['COFFEE 1', 'COFFEE 2'],
      name: 'Coffee',
    });
    const merged = await monzoApp.call('POST', '/payees/merge', {
      payees: ['Coffee'],
      name: 'Coffee Shop',
    });
    expect(merged.body.rules).toEqual([
      expect.objectContaining({
        query: 'payee in ["COFFEE 1", "COFFEE 2", Coffee]',
        payee: 'Coffee Shop',
      }),
    ]);
    const rules = await monzoApp.call.body('GET', '/rules');
    expect(rules.map((rule) => [rule.name, rule.payee])).toEqual([
      ['Rename to Coffee Shop', 'Coffee Shop'],
      ['Mine', 'Coffee Shop'],
      ['Tea', 'Tea Room'],
    ]);
  });

  it('lets a transfer rule become one that only renames', async () => {
    await seed();
    const { id: cash } = await monzoApp.call.body('POST', '/accounts', {
      name: 'Cash',
      type: 'cash',
    });
    const rule = await monzoApp.call.body('POST', '/rules', {
      name: 'ATM',
      query: 'payee ~ atm',
      categoryId: 'transfer',
      transferAccountId: cash,
    });
    const changed = await monzoApp.call('PATCH', `/rules/${rule.id}`, {
      categoryId: null,
      transferAccountId: null,
      payee: 'Cash machine',
    });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({
      categoryId: null,
      transferAccountId: null,
      payee: 'Cash machine',
    });
  });

  it('renames bank payees and sets memos as they import, before categorising by the new name', async () => {
    const { food } = await seed();
    await monzoApp.call('POST', '/rules', {
      name: 'Grocer',
      query: queryOf([is('Grocer & Co')]),
      payee: 'The Grocer',
    });
    await monzoApp.call('POST', '/rules', {
      name: 'Food',
      query: queryOf([is('The Grocer')]),
      categoryId: food,
      memo: 'Weekly shop',
    });
    await monzoApp.call('POST', '/rules', {
      name: 'Coffee',
      query: queryOf([is('Coffee Cart')]),
      payee: 'Coffee',
      memo: 'Flat white',
    });
    const accountId = await linkMonzo(monzoApp);
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
    expect(items.find((tx) => tx.payee === 'The Grocer')).toMatchObject({
      categoryId: food,
      memo: 'Weekly shop',
      memoByHand: false,
    });
    expect(await monzoApp.call.body('GET', '/pending')).toEqual([
      expect.objectContaining({ payee: 'Coffee', memo: 'Flat white' }),
    ]);

    await monzoApp.call('POST', '/payees/merge', {
      payees: ['Coffee'],
      name: 'Coffee Shop',
      addRules: false,
    });
    expect(await monzoApp.call.body('GET', '/pending')).toEqual([
      expect.objectContaining({ payee: 'Coffee Shop' }),
    ]);
  });

  describe('the name that the bank sent', () => {
    it('is kept as a payment comes in, so the rule that renamed it can be named', async () => {
      const { food } = await seed();
      await monzoApp.call('POST', '/rules', {
        name: 'Grocer',
        query: queryOf([is('Grocer & Co')]),
        payee: 'The Grocer',
      });
      await monzoApp.call('POST', '/rules', {
        name: 'Coffee',
        query: queryOf([is('Coffee Cart')]),
        payee: 'Coffee',
      });
      const byBankName = await monzoApp.call.body('POST', '/rules', {
        name: 'Food',
        query: queryOf([is('Grocer & Co')]),
        categoryId: null,
        memo: 'x',
      });
      const accountId = await linkMonzo(monzoApp);
      await monzoApp.call('POST', `/accounts/${accountId}/sync`);
      expect(await renameOf('The Grocer')).toMatchObject({
        rename: { from: 'Grocer & Co', ruleName: 'Grocer' },
      });

      await monzoApp.call('PATCH', `/rules/${byBankName.id}`, { categoryId: food });
      await monzoApp.call('POST', '/rules/apply');
      expect(await renameOf('The Grocer')).toMatchObject({ categoryId: food, source: 'rule' });

      const [pending] = await monzoApp.call.body('GET', '/pending');
      await monzoApp.call('POST', `/pending/${accountId}/${pending!.importId}/settle`);
      expect(await renameOf('Coffee')).toMatchObject({
        rename: { from: 'Coffee Cart', ruleName: 'Coffee' },
      });
    });

    it('is noted when a merge or applying rules changes it later, and stays the first one', async () => {
      const { spend } = await seed();
      await spend('LIDL 1');
      await spend('ALDI 1');
      await monzoApp.call('POST', '/payees/merge', { payees: ['LIDL 1'], name: 'Lidl' });
      expect(await renameOf('Lidl')).toMatchObject({
        rename: { from: 'LIDL 1', ruleName: 'Rename to Lidl' },
      });
      await monzoApp.call('POST', '/payees/merge', {
        payees: ['Lidl'],
        name: 'Discounter',
        addRules: false,
      });
      expect(await renameOf('Discounter')).toMatchObject({
        rename: { from: 'LIDL 1', ruleName: null },
      });

      await monzoApp.call('POST', '/rules', {
        name: 'Aldi',
        query: queryOf([is('ALDI 1')]),
        payee: 'Aldi',
      });
      await monzoApp.call('POST', '/rules/apply');
      expect(await renameOf('Aldi')).toMatchObject({
        rename: { from: 'ALDI 1', ruleName: 'Aldi' },
      });
    });
  });

  it('needs a rule to rename or categorise', async () => {
    const { food } = await seed();
    const query = queryOf([is('x')]);
    expect(await monzoApp.call.error('POST', '/rules', { name: 'Nothing', query })).toContain(
      RULE_DOES_NOTHING,
    );
    const rename = await monzoApp.call.body('POST', '/rules', {
      name: 'Rename',
      query,
      payee: 'X',
      categoryId: food,
    });
    expect(await monzoApp.call.body('PATCH', `/rules/${rename.id}`, { payee: '' })).toMatchObject({
      payee: null,
      categoryId: food,
    });
    expect(await monzoApp.call.status('PATCH', `/rules/${rename.id}`, { categoryId: null })).toBe(
      400,
    );
    expect(await monzoApp.call.status('PATCH', '/rules/missing', { payee: 'Y' })).toBe(404);
    await monzoApp.call('PATCH', `/rules/${rename.id}`, { payee: 'X' });
    const { categories } = await monzoApp.call.body('GET', '/categories');
    await monzoApp.call(
      'DELETE',
      `/categories/${categories.find((category) => category.name === 'Food')!.id}`,
    );
    expect(await monzoApp.call.body('GET', '/rules')).toEqual([
      expect.objectContaining({
        id: rename.id,
        payee: 'X',
        categoryId: null,
        transferAccountId: null,
      }),
    ]);
  });
});
