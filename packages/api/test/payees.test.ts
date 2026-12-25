import { RULE_DOES_NOTHING, conditionsToQuery, type Condition } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let m: TestApp;

beforeEach(async () => {
  m = await createTestApp();
});
afterEach(async () => {
  await m.close();
});

const is = (value: string) => ({ type: 'text', field: 'payee', operator: 'is', value });

async function link(): Promise<string> {
  const started = await m.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
  const url = new URL(started.body.link);
  const callback = new URL((await m.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
  const reference = callback.searchParams.get('state') as string;
  const code = callback.searchParams.get('code');
  await m.call('POST', `/bank/links/${reference}/complete`, { code });
  return (await m.call('POST', `/bank/links/${reference}/complete`, { code })).body.accountIds[0];
}

async function seed() {
  const group = (await m.call('POST', '/groups', { name: 'Spending' })).body;
  const food = (await m.call('POST', '/categories', { groupId: group.id, name: 'Food' })).body.id as string;
  const account = (await m.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
  const spend = (payee: string, date = '2026-12-01') =>
    m.call('POST', '/transactions', { accountId: account.id, date, payee, amount: -100 });
  return { account: account.id as string, food, spend };
}

describe('payees', () => {
  it('suggests payees to merge, until told they aren’t the same', async () => {
    const { spend } = await seed();
    for (const payee of ['Tesco', 'Tesco', 'TESCO STORES 3321', 'Starbucks', 'Starbuks', 'Boots']) await spend(payee);
    const similar = async () =>
      (await m.call('GET', '/payees/similar')).body.map((group: { name: string }[]) => group.map((payee) => payee.name));
    expect(await similar()).toEqual([
      ['Tesco', 'TESCO STORES 3321'],
      ['Starbucks', 'Starbuks'],
    ]);
    expect((await m.call('POST', '/payees/not-same', { payees: ['Starbucks', 'Starbuks', 'Starbucks'] })).status).toBe(200);
    expect(await similar()).toEqual([['Tesco', 'TESCO STORES 3321']]);
    await m.call('POST', '/payees/not-same', { payees: ['Tesco', 'TESCO STORES 3321'] });
    expect(await similar()).toEqual([]);
    expect((await m.call('POST', '/payees/not-same', { payees: ['Tesco'] })).status).toBe(400);

    // One left out of a group, the rest still together.
    for (const payee of ['Costa', 'COSTA COFFEE', 'Costa Rica Imports']) await spend(payee);
    expect(await similar()).toEqual([['Costa', 'COSTA COFFEE', 'Costa Rica Imports']]);
    await m.call('POST', '/payees/not-same', { payee: 'Costa Rica Imports', others: ['Costa', 'COSTA COFFEE', 'Costa Rica Imports'] });
    expect(await similar()).toEqual([['Costa', 'COSTA COFFEE']]);
  });

  it('lists payees in use, most used first', async () => {
    const { spend } = await seed();
    await spend('Tesco');
    await spend('Tesco', '2026-12-05');
    await spend('TESCO STORES');
    await spend('');
    await m.call('POST', '/rules', { name: 'Tesco', query: q([is('TESCO STORES')]), payee: 'Tesco' });
    expect((await m.call('GET', '/payees')).body).toEqual([
      { name: 'Tesco', count: 2, lastDate: '2026-12-05', renamedFrom: 1, tags: [] },
      { name: 'TESCO STORES', count: 1, lastDate: '2026-12-01', renamedFrom: 0, tags: [] },
    ]);
  });

  it('tags payees, which rules and searches find with payee.tag, and keeps the tags when payees merge', async () => {
    const { food, spend } = await seed();
    await spend('The Crown');
    await spend('Archies');
    await spend('Tesco');
    expect((await m.call('PUT', '/payees/tags', { payee: 'The Crown', tags: ['Bar', 'pub', 'bar'] })).body).toEqual({
      payee: 'The Crown',
      tags: ['bar', 'pub'],
    });
    await m.call('PUT', '/payees/tags', { payee: 'Archies', tags: ['bar'] });
    await m.call('PUT', '/payees/tags', { payee: 'Tesco', tags: ['shop'] });
    expect((await m.call('PUT', '/payees/tags', { payee: ' ', tags: [] })).status).toBe(400);
    const search = async (q: string) =>
      ((await m.call('GET', `/transactions?q=${encodeURIComponent(q)}`)).body.items as { payee: string }[]).map((tx) => tx.payee).sort();
    expect(await search('payee.tag = bar')).toEqual(['Archies', 'The Crown']);
    expect(await search('payee.tag != bar')).toEqual(['Tesco']);

    // A rule by payee tag categorises them.
    await m.call('POST', '/rules', { name: 'Bars', query: 'payee.tag = bar', categoryId: food });
    await m.call('POST', '/rules/apply');
    const categorised = (await m.call('GET', '/transactions')).body.items as { payee: string; categoryId: string | null }[];
    expect(
      categorised
        .filter((tx) => tx.categoryId === food)
        .map((tx) => tx.payee)
        .sort(),
    ).toEqual(['Archies', 'The Crown']);

    // Merged, the payee has all their tags; taking them all off forgets it.
    await m.call('POST', '/payees/merge', { payees: ['The Crown', 'Tesco'], name: 'Archies', addRules: false });
    expect((await m.call('GET', '/payees')).body).toEqual([expect.objectContaining({ name: 'Archies', tags: ['bar', 'pub', 'shop'] })]);
    await m.call('POST', '/payees/merge', { payees: ['Archies'], name: 'Pub', addRules: false });
    await m.call('PUT', '/payees/tags', { payee: 'Pub', tags: [] });
    expect((await m.call('GET', '/payees')).body).toEqual([expect.objectContaining({ name: 'Pub', tags: [] })]);
  });

  it('merges payees into one name, with rules for those to come', async () => {
    const { spend } = await seed();
    await spend('TESCO STORES 1');
    await spend('TESCO STORES 2');
    await spend('Tesco');
    const groceries = (await m.call('POST', '/rules', { name: 'Groceries', query: 'payee = Tesco', payee: 'Tesco' })).body;
    const merged = await m.call('POST', '/payees/merge', { payees: ['TESCO STORES 1', 'TESCO STORES 2', 'Tesco', ''], name: ' Tesco ' });
    expect(merged.status).toBe(200);
    expect(merged.body.renamed).toBe(2);
    // One rule for all of them.
    expect(merged.body.rules).toEqual([
      expect.objectContaining({
        name: 'Rename to Tesco',
        query: 'payee in ["TESCO STORES 1", "TESCO STORES 2"]',
        payee: 'Tesco',
        categoryId: null,
      }),
    ]);
    // At the top, so the rules below see the new name.
    expect((await m.call('GET', '/rules')).body.map((rule: { name: string }) => rule.name)).toEqual(['Rename to Tesco', 'Groceries']);
    await m.call('DELETE', `/rules/${String(groceries.id)}`);
    expect((await m.call('GET', '/payees')).body).toEqual([expect.objectContaining({ name: 'Tesco', count: 3, renamedFrom: 1 })]);

    // A later merge into the same name adds to that rule.
    await spend('TESCO EXPRESS');
    const again = await m.call('POST', '/payees/merge', { payees: ['TESCO EXPRESS', 'TESCO STORES 1'], name: 'Tesco' });
    expect(again.body.rules).toEqual([
      expect.objectContaining({ query: 'payee in ["TESCO STORES 1", "TESCO STORES 2", "TESCO EXPRESS"]' }),
    ]);
    expect((await m.call('GET', '/rules')).body).toHaveLength(1);
    // Once you've changed it to do more, a new rule is made instead.
    const rule = (await m.call('GET', '/rules')).body[0];
    await m.call('PATCH', `/rules/${String(rule.id)}`, { query: 'payee ~ tesco' });
    expect((await m.call('POST', '/payees/merge', { payees: ['Lidl'], name: 'Tesco' })).body.rules).toEqual([
      expect.objectContaining({ name: 'Rename to Tesco', query: 'payee = Lidl' }),
    ]);
    expect((await m.call('GET', '/rules')).body).toHaveLength(2);
    // A rule naming one payee takes more too.
    await m.call('DELETE', `/rules/${String(rule.id)}`);
    expect((await m.call('POST', '/payees/merge', { payees: ['Aldi'], name: 'Tesco' })).body.rules).toEqual([
      expect.objectContaining({ query: 'payee in [Lidl, Aldi]' }),
    ]);

    // Without rules, and with nothing to rename.
    expect((await m.call('POST', '/payees/merge', { payees: ['Tesco'], name: 'Tesco', addRules: false })).body).toEqual({
      renamed: 0,
      rules: [],
    });
    expect((await m.call('POST', '/payees/merge', { payees: [], name: 'Tesco' })).status).toBe(400);
    expect((await m.call('POST', '/payees/merge', { payees: ['Tesco'], name: '  ' })).status).toBe(400);
  });

  it('keeps renaming payees merged earlier when the name they got is merged away', async () => {
    const { spend } = await seed();
    await spend('COFFEE 1');
    await spend('COFFEE 2');
    await m.call('POST', '/rules', { name: 'Mine', query: 'payee = Espresso', payee: 'Coffee' });
    await m.call('POST', '/rules', { name: 'Tea', query: 'payee = Tea', payee: 'Tea Room' });
    await m.call('POST', '/payees/merge', { payees: ['COFFEE 1', 'COFFEE 2'], name: 'Coffee' });
    const merged = await m.call('POST', '/payees/merge', { payees: ['Coffee'], name: 'Coffee Shop' });
    // One rule renames them all, and your own follows too.
    expect(merged.body.rules).toEqual([
      expect.objectContaining({ query: 'payee in ["COFFEE 1", "COFFEE 2", Coffee]', payee: 'Coffee Shop' }),
    ]);
    expect((await m.call('GET', '/rules')).body.map((rule: { name: string; payee: string }) => [rule.name, rule.payee])).toEqual([
      ['Rename to Coffee Shop', 'Coffee Shop'],
      ['Mine', 'Coffee Shop'],
      ['Tea', 'Tea Room'],
    ]);
  });

  it('lets a transfer rule become one that only renames', async () => {
    await seed();
    const cash = (await m.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body.id;
    const rule = (await m.call('POST', '/rules', { name: 'ATM', query: 'payee ~ atm', categoryId: 'transfer', transferAccountId: cash }))
      .body;
    const changed = await m.call('PATCH', `/rules/${String(rule.id)}`, {
      categoryId: null,
      transferAccountId: null,
      payee: 'Cash machine',
    });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ categoryId: null, transferAccountId: null, payee: 'Cash machine' });
  });

  it('renames bank payees and sets memos as they import, before categorising by the new name', async () => {
    const { food } = await seed();
    await m.call('POST', '/rules', { name: 'Grocer', query: q([is('Grocer & Co')]), payee: 'The Grocer' });
    await m.call('POST', '/rules', { name: 'Food', query: q([is('The Grocer')]), categoryId: food, memo: 'Weekly shop' });
    await m.call('POST', '/rules', { name: 'Coffee', query: q([is('Coffee Cart')]), payee: 'Coffee', memo: 'Flat white' });
    const accountId = await link();
    await m.call('POST', `/accounts/${accountId}/sync`);
    const items = (await m.call('GET', `/transactions?accountId=${accountId}`)).body.items;
    expect(items.find((tx: { payee: string }) => tx.payee === 'The Grocer')).toMatchObject({
      categoryId: food,
      memo: 'Weekly shop',
      memoByHand: false,
    });
    expect((await m.call('GET', '/pending')).body).toEqual([expect.objectContaining({ payee: 'Coffee', memo: 'Flat white' })]);

    // Merging renames pending payments too.
    await m.call('POST', '/payees/merge', { payees: ['Coffee'], name: 'Coffee Shop', addRules: false });
    expect((await m.call('GET', '/pending')).body).toEqual([expect.objectContaining({ payee: 'Coffee Shop' })]);
  });

  it('needs a rule to rename or categorise', async () => {
    const { food } = await seed();
    expect((await m.call('POST', '/rules', { name: 'Nothing', query: q([is('x')]) })).body.error.message).toContain(RULE_DOES_NOTHING);
    const rename = (await m.call('POST', '/rules', { name: 'Rename', query: q([is('x')]), payee: 'X', categoryId: food })).body;
    expect((await m.call('PATCH', `/rules/${String(rename.id)}`, { payee: '' })).body).toMatchObject({ payee: null, categoryId: food });
    expect((await m.call('PATCH', `/rules/${String(rename.id)}`, { categoryId: null })).status).toBe(400);
    expect((await m.call('PATCH', '/rules/missing', { payee: 'Y' })).status).toBe(404);
    // A rule that renames outlives the category it also set.
    await m.call('PATCH', `/rules/${String(rename.id)}`, { payee: 'X' });
    await m.call(
      'DELETE',
      `/categories/${String((await m.call('GET', '/categories')).body.categories.find((c: { name: string }) => c.name === 'Food').id)}`,
    );
    expect((await m.call('GET', '/rules')).body).toEqual([
      expect.objectContaining({ id: rename.id, payee: 'X', categoryId: null, transferAccountId: null }),
    ]);
  });
});

describe('dashboard', () => {
  it('pays a bill due next month, before the next pay day, from next month’s money', async () => {
    const { food } = await seed();
    await m.call('POST', '/recurring', {
      name: 'Pay',
      frequency: 'monthly',
      categoryId: null,
      query: 'payee = Acme',
      amount: 250000,
      anchorDate: '2026-12-10',
      isSalary: true,
    });
    await m.call('POST', '/recurring', {
      name: 'Big shop',
      frequency: 'once',
      categoryId: food,
      query: 'payee = Bigshop',
      amount: -5000,
      anchorDate: '2027-01-05',
    });
    const short = async () => {
      const [{ billsAtRisk, billsDue, period }, december, january] = await Promise.all(
        ['/dashboard', '/budget/2026-12', '/budget/2027-01'].map(async (path) => (await m.call('GET', path)).body),
      );
      expect(period).toMatchObject({ from: '2026-12-10', to: '2027-01-09' });
      const inMonth = [december, january].map((month) => month.groups[0].categories[0].billsShort);
      return [billsAtRisk.length, billsDue.length, ...inMonth];
    };
    expect(await short()).toEqual([1, 1, 0, 5000]);
    await m.call('PUT', `/budget/2027-01/categories/${food}`, { amount: 5000 });
    expect(await short()).toEqual([0, 0, 0, 0]);
  });

  it('shows bills this pay period their categories cannot cover, and what is left to categorise', async () => {
    const { food, spend } = await seed();
    await spend('Unknown');
    await spend('Shop');
    // Last month's are left for the budget of that month.
    await spend('Last month', '2026-11-20');
    const tracking = (await m.call('POST', '/accounts', { name: 'House', type: 'savings', onBudget: false })).body;
    await m.call('POST', '/transactions', { accountId: tracking.id, date: '2026-12-01', payee: 'Valuation', amount: 100 });
    const contains = (value: string) => [{ type: 'text', field: 'payee', operator: 'contains', value }];
    await m.call('POST', '/recurring', {
      name: 'Pay',
      frequency: 'monthly',
      categoryId: null,
      query: q(contains('acme')),
      amount: 250000,
      anchorDate: '2026-11-28',
      isSalary: true,
    });
    await m.call('POST', '/recurring', {
      name: 'Big shop',
      frequency: 'monthly',
      categoryId: food,
      query: q(contains('bigshop')),
      amount: -5000,
      anchorDate: '2026-12-20',
    });
    const dashboard = (await m.call('GET', '/dashboard')).body;
    expect(dashboard).toEqual({
      period: { from: '2026-11-28', to: '2026-12-27', fromPay: true },
      billsAtRisk: [expect.objectContaining({ name: 'Food', needed: 5000, short: 5000 })],
      billsDue: [{ categoryId: food, needed: 5000, payments: [expect.objectContaining({ name: 'Big shop', date: '2026-12-20' })] }],
      // Pay was due on the 28th and hasn't been seen; the big shop is due within the week.
      upcoming: [
        expect.objectContaining({ name: 'Pay', date: '2026-11-28', amount: 250000, status: 'late' }),
        expect.objectContaining({ name: 'Big shop', date: '2026-12-20', amount: -5000, status: 'due' }),
      ],
      toCategorise: expect.any(Array),
      recent: expect.any(Array),
      month: '2026-12',
    });
    // This month's, on budget, with what they are.
    expect(dashboard.toCategorise.map((item: { payee: string }) => item.payee).sort()).toEqual(['Shop', 'Unknown']);
    expect(dashboard.toCategorise[0]).toMatchObject({ importId: null, date: '2026-12-01', amount: -100, memo: '' });
  });

  it('lists the latest transactions in every account for the home page, without transfers', async () => {
    const { account, food } = await seed();
    const recent = async () =>
      (await m.call('GET', '/dashboard')).body.recent.map((item: { payee: string; categoryId: string | null }) => [
        item.payee,
        item.categoryId,
      ]);
    expect(await recent()).toEqual([]);
    const house = (await m.call('POST', '/accounts', { name: 'House', type: 'savings', onBudget: false })).body.id;
    const add = (payee: string, date: string, extra: Record<string, unknown> = {}) =>
      m.call('POST', '/transactions', { accountId: account, payee, date, amount: -100, ...extra });
    for (let day = 1; day <= 6; day++) await add(`Shop ${String(day)}`, `2026-11-0${String(day)}`);
    await add('Lunch', '2026-12-02', { categoryId: food });
    await add('Valuation', '2026-12-01', { accountId: house, amount: 5000 });
    await add('Moved', '2026-12-03', { transferAccountId: house });
    const both = (await add('Both', '2026-12-01')).body.id;
    await m.call('PUT', `/transactions/${String(both)}/splits`, {
      splits: [
        { categoryId: food, amount: -60 },
        { categoryId: food, amount: -40 },
      ],
    });
    const payment = { date: '2026-12-02', amount: -300, memo: '' };
    await m.repository.pending.replacePending(account, [
      { ...payment, importId: 'p1', payee: 'Card shop' },
      { ...payment, importId: 'p0', payee: 'Old card shop', date: '2026-10-30' },
      { ...payment, importId: 'p2', payee: 'To the house', categoryId: 'transfer', transferAccountId: house },
    ]);
    // The last seven, newest first, and what's pending before what has settled the same day.
    expect(await recent()).toEqual([
      ['Card shop', null],
      ['Lunch', food],
      ['Both', 'split'],
      ['Valuation', null],
      ['Shop 6', null],
      ['Shop 5', null],
      ['Shop 4', null],
      // Older, and still without a category.
      ['Old card shop', null],
    ]);
    expect((await m.call('GET', '/dashboard')).body.recent[2].splits).toHaveLength(2);

    // Once the budget takes in November, its ones with no category stay however many come after.
    await m.call('PUT', `/budget/2026-11/categories/${food}`, { amount: 100 });
    const names = async () => (await recent()).map(([payee]: [string]) => payee);
    expect((await names()).slice(6)).toEqual(['Shop 4', 'Shop 3', 'Shop 2', 'Shop 1', 'Old card shop']);
    const older = (await m.call('GET', '/dashboard')).body.recent.at(-3);
    await m.call('PATCH', `/transactions/${String(older.id)}`, { categoryId: food });
    expect((await names()).slice(6)).toEqual(['Shop 4', 'Shop 3', 'Shop 1', 'Old card shop']);
  });
});
