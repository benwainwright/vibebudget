import { INCOME_CATEGORY_ID, conditionsToQuery, type Condition, type RecurringInput } from '@budget/core';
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

const fuzzy = (value: string) => ({ type: 'text', field: 'payee', operator: 'fuzzy', value });
const between = (min: number | null, max: number | null) => ({ type: 'amount', direction: 'outflow', min, max });

async function seed() {
  const group = (await testApp.call('POST', '/groups', { name: 'Spending' })).body;
  const category = async (name: string) => (await testApp.call('POST', '/categories', { groupId: group.id, name })).body.id as string;
  const account = (await testApp.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
  const spend = async (payee: string, amount: number, date = '2026-12-01') =>
    (await testApp.call('POST', '/transactions', { accountId: account.id, date, payee, amount })).body;
  return { groceries: await category('Groceries'), snacks: await category('Snacks'), rent: await category('Rent'), account, spend };
}

describe('rules', () => {
  it('creates, lists, edits, reorders and deletes rules', async () => {
    const { groceries, snacks } = await seed();
    const first = await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: groceries });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ name: 'Londis', enabled: true, sortOrder: 1, categoryId: groceries });
    const second = (await testApp.call('POST', '/rules', { name: 'Small', query: queryOf([between(null, 500)]), categoryId: snacks })).body;
    expect(second.sortOrder).toBe(2);

    const edited = await testApp.call('PATCH', `/rules/${String(first.body.id)}`, { enabled: false, name: 'Londis shop' });
    expect(edited.body).toMatchObject({ enabled: false, name: 'Londis shop' });

    const reordered = (await testApp.call('PUT', '/rules/order', { ids: [second.id] })).body;
    expect(reordered.map((rule: { name: string }) => rule.name)).toEqual(['Small', 'Londis shop']);
    expect((await testApp.call('GET', '/rules')).body.map((rule: { sortOrder: number }) => rule.sortOrder)).toEqual([1, 2]);

    expect((await testApp.call('DELETE', `/rules/${String(second.id)}`)).status).toBe(200);
    expect((await testApp.call('GET', '/rules')).body).toHaveLength(1);
  });

  it('checks rule input', async () => {
    expect((await testApp.call('POST', '/rules', { name: 'x', query: queryOf([]), categoryId: INCOME_CATEGORY_ID })).status).toBe(400);
    expect((await testApp.call('POST', '/rules', { name: 'x', query: queryOf([fuzzy('a')]), categoryId: 'missing' })).status).toBe(404);
    expect((await testApp.call('POST', '/rules', { name: 'x', query: queryOf([fuzzy('a')]), categoryId: INCOME_CATEGORY_ID })).status).toBe(
      201,
    );
    expect((await testApp.call('PATCH', '/rules/missing', { name: 'y' })).status).toBe(404);
    expect((await testApp.call('DELETE', '/rules/missing')).status).toBe(404);
    expect((await testApp.call('PUT', '/rules/order', { ids: ['missing'] })).status).toBe(404);
  });

  it('applies the first matching rule to uncategorised transactions, and previews matches', async () => {
    const { groceries, snacks, spend } = await seed();
    await testApp.call('POST', '/rules', {
      name: 'Small Londis',
      query: queryOf([fuzzy('londis'), between(null, 500)]),
      categoryId: snacks,
    });
    await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: groceries });
    const big = await spend('LONDIS 1234', -2599);
    const small = await spend('LONDS LDN', -350);
    const other = await spend('Tesco', -2000);
    const kept = (
      await testApp.call('POST', '/transactions', {
        accountId: big.accountId,
        date: '2026-12-02',
        payee: 'Londis',
        amount: -100,
        categoryId: groceries,
      })
    ).body;

    const preview = await testApp.call('POST', '/rules/preview', { query: queryOf([fuzzy('londis')]) });
    expect(preview.body.count).toBe(3);
    expect(preview.body.examples[0].id).toBe(kept.id);
    expect((await testApp.call('POST', '/rules/preview', { query: 'category = groceries and amount < 2' })).body.count).toBe(1);
    expect((await testApp.call('POST', '/rules/preview', { query: 'payee = (' })).status).toBe(400);

    expect((await testApp.call('POST', '/rules/apply')).body).toEqual({ categorised: 2, linked: 0, renamed: 0, memos: 0 });
    const byId = new Map(
      (await testApp.call('GET', '/transactions')).body.items.map((tx: { id: string; categoryId: string }) => [tx.id, tx.categoryId]),
    );
    expect(byId.get(big.id)).toBe(groceries);
    expect(byId.get(small.id)).toBe(snacks);
    expect(byId.get(other.id)).toBeNull();
    expect(byId.get(kept.id)).toBe(groceries);
    expect((await testApp.call('POST', '/rules/apply')).body).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('renames and categorises with one rule, renaming ones that already have a category', async () => {
    const { groceries, snacks, account, spend } = await seed();
    const plain = await spend('Abm Catering LTD - Zen', -265);
    const kept = (
      await testApp.call('POST', '/transactions', {
        accountId: account.id,
        date: '2026-12-01',
        payee: 'Abm Catering LTD - Zen',
        amount: -115,
        categoryId: groceries,
      })
    ).body;
    await testApp.call('POST', '/rules', {
      name: 'Eats',
      query: queryOf([fuzzy('Abm Catering LTD - Zen')]),
      categoryId: snacks,
      payee: 'Eats',
    });
    expect((await testApp.call('POST', '/rules/apply')).body).toEqual({ categorised: 1, linked: 0, renamed: 2, memos: 0 });
    const byId = new Map((await testApp.call('GET', '/transactions')).body.items.map((tx: { id: string }) => [tx.id, tx]));
    expect(byId.get(plain.id)).toMatchObject({ payee: 'Eats', categoryId: snacks });
    expect(byId.get(kept.id)).toMatchObject({ payee: 'Eats', categoryId: groceries });
    expect((await testApp.call('POST', '/rules/apply')).body).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('sets memos, apart from ones you typed yourself', async () => {
    const { groceries, account, spend } = await seed();
    const memoOf = async (id: string) =>
      (await testApp.call('GET', '/transactions')).body.items.find((tx: { id: string }) => tx.id === id) as {
        memo: string;
        memoByHand: boolean;
      };
    const plain = await spend('Odeon', -900);
    const typed = (
      await testApp.call('POST', '/transactions', {
        accountId: account.id,
        date: '2026-12-01',
        payee: 'Odeon',
        amount: -800,
        memo: 'With Sam',
      })
    ).body;
    expect([plain.memoByHand, typed.memoByHand]).toEqual([false, true]);
    const rule = (await testApp.call('POST', '/rules', { name: 'Film', query: 'payee ~ odeon', memo: 'Film night', categoryId: groceries }))
      .body;
    expect(rule).toMatchObject({ memo: 'Film night', payee: null });
    expect((await testApp.call('POST', '/rules/apply')).body).toEqual({ categorised: 2, linked: 0, renamed: 0, memos: 1 });
    expect(await memoOf(plain.id)).toMatchObject({ memo: 'Film night', memoByHand: false });
    expect(await memoOf(typed.id)).toMatchObject({ memo: 'With Sam', memoByHand: true });
    expect((await testApp.call('POST', '/rules/apply')).body).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });

    await testApp.call('PATCH', `/transactions/${String(plain.id)}`, { memo: 'Film night', note: 'x' });
    expect(await memoOf(plain.id)).toMatchObject({ memoByHand: false });
    await testApp.call('PATCH', `/transactions/${String(plain.id)}`, { memo: 'Alone' });
    await testApp.call('PATCH', `/transactions/${String(typed.id)}`, { memo: '' });
    expect((await testApp.call('POST', '/rules/apply')).body).toMatchObject({ memos: 1 });
    expect(await memoOf(plain.id)).toMatchObject({ memo: 'Alone', memoByHand: true });
    expect(await memoOf(typed.id)).toMatchObject({ memo: 'Film night', memoByHand: false });

    await testApp.call('DELETE', `/categories/${groceries}`);
    expect((await testApp.call('GET', '/rules')).body).toEqual([
      expect.objectContaining({ id: rule.id, memo: 'Film night', categoryId: null }),
    ]);
    expect((await testApp.call('PATCH', `/rules/${String(rule.id)}`, { memo: null })).status).toBe(400);
    expect((await testApp.call('PATCH', `/rules/${String(rule.id)}`, { memo: '' })).body).toMatchObject({ memo: '' });
    expect((await testApp.call('POST', '/rules/apply')).body).toMatchObject({ memos: 1 });
    expect(await memoOf(typed.id)).toMatchObject({ memo: '' });
  });

  it('changes the category of everything a rule matches, when asked, but not splits or transfers', async () => {
    const { groceries, snacks, rent, account, spend } = await seed();
    const categorised = async (payee: string, categoryId: string) =>
      (await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-02', payee, amount: -1200, categoryId })).body;
    const wrong = await spend('Bee Barbers', -1200);
    const old = (await testApp.call('POST', '/rules', { name: 'Old', query: queryOf([fuzzy('bee barbers')]), categoryId: groceries })).body;
    await testApp.call('POST', '/rules/apply');
    await testApp.call('DELETE', `/rules/${String(old.id)}`);
    const mine = await categorised('Bee Barbers', groceries);
    const right = await categorised('Bee Barbers', snacks);
    const other = await categorised('Bee Network', groceries);
    const split = await spend('Bee Barbers', -3000);
    await testApp.call('PUT', `/transactions/${String(split.id)}/splits`, {
      splits: [
        { categoryId: rent, amount: -1000 },
        { categoryId: groceries, amount: -2000 },
      ],
    });
    const savings = (await testApp.call('POST', '/accounts', { name: 'Savings', type: 'savings' })).body;
    const moved = await spend('Bee Barbers', -500);
    await testApp.call('PATCH', `/transactions/${String(moved.id)}`, { transferAccountId: savings.id });
    const rule = (
      await testApp.call('POST', '/rules', {
        name: 'Barbers',
        query: queryOf([{ ...fuzzy('bee network'), not: true }, { ...fuzzy('bee barbers') }]),
        categoryId: snacks,
      })
    ).body;

    expect((await testApp.call('POST', `/rules/${String(rule.id)}/recategorise`)).body).toEqual({ recategorised: 1 });
    const byId = new Map((await testApp.call('GET', '/transactions')).body.items.map((tx: { id: string }) => [tx.id, tx]));
    expect(byId.get(wrong.id)).toMatchObject({ categoryId: snacks });
    expect(byId.get(right.id)).toMatchObject({ categoryId: snacks });
    expect(byId.get(mine.id)).toMatchObject({ categoryId: groceries, categoryByHand: true });
    expect(byId.get(other.id)).toMatchObject({ categoryId: groceries });
    expect(byId.get(split.id)).toMatchObject({ categoryId: 'split' });
    expect(byId.get(moved.id)).toMatchObject({ transferAccountId: savings.id });

    const rename = (await testApp.call('POST', '/rules', { name: 'Name', query: queryOf([fuzzy('bee')]), payee: 'Bee' })).body;
    expect((await testApp.call('POST', `/rules/${String(rename.id)}/recategorise`)).body).toEqual({ recategorised: 0 });
    expect((await testApp.call('POST', '/rules/missing/recategorise')).body).toEqual({ recategorised: 0 });
  });

  it('suggests schedules for repeating payments, until one is set up or dismissed', async () => {
    const { spend } = await seed();
    for (const date of ['2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05']) await spend('Netflix', -1099, date);
    for (const date of ['2026-10-01', '2026-11-01', '2026-12-01']) await spend('Gym', -3000, date);
    const [netflix, gym] = (await testApp.call('GET', '/recurring/suggestions')).body;
    expect(netflix).toMatchObject({ name: 'Netflix', frequency: 'monthly', amount: -1099, count: 4, nextDate: '2027-01-05' });
    expect(gym).toMatchObject({ name: 'Gym' });

    expect((await testApp.call('POST', '/recurring/suggestions/dismiss', { key: gym.key })).status).toBe(200);
    await testApp.call('POST', '/recurring/suggestions/dismiss', { key: gym.key });
    await testApp.call('POST', '/recurring', {
      name: 'Netflix',
      frequency: 'monthly',
      query: netflix.query,
      amount: netflix.amount,
      anchorDate: netflix.lastDate,
    });
    expect((await testApp.call('GET', '/recurring/suggestions')).body).toEqual([]);
    expect((await testApp.call('POST', '/recurring/suggestions/dismiss', { key: '' })).status).toBe(400);
  });

  it('keeps each scan for the day, and looks only at the last six months for the home page', async () => {
    const { spend } = await seed();
    for (const date of ['2024-11-20', '2025-11-20', '2026-11-20']) await spend('Insurer', -30_000, date);
    for (const date of ['2026-10-03', '2026-11-03', '2026-12-03']) await spend('Spotify', -1199, date);
    const names = async (scope: string) =>
      (await testApp.call('GET', `/recurring/suggestions?scope=${scope}`)).body.map((suggestion: { name: string }) => suggestion.name);
    expect(await names('recent')).toEqual(['Spotify']);
    expect(await names('all')).toEqual(['Spotify', 'Insurer']);
    expect((await testApp.call('GET', '/recurring/suggestions?scope=soon')).status).toBe(400);

    for (const date of ['2026-10-10', '2026-11-10', '2026-12-10']) await spend('Gym', -3000, date);
    expect(await names('recent')).toEqual(['Spotify']);
    testApp.setNow(new Date(Date.parse('2026-12-16T09:00:00Z')));
    expect(await names('recent')).toEqual(['Gym', 'Spotify']);
    expect(await names('all')).toEqual(['Gym', 'Spotify', 'Insurer']);

    const spotify = (await testApp.call('GET', '/recurring/suggestions?scope=recent')).body[1];
    for (const date of ['2026-10-12', '2026-11-12', '2026-12-12']) await spend('Cinema', -1500, date);
    await testApp.call('POST', '/recurring', {
      name: 'Spotify',
      frequency: 'monthly',
      anchorDate: '2026-12-03',
      query: spotify.query,
      amount: spotify.amount,
    });
    expect(await names('recent')).toEqual(['Gym']);
    expect(await names('all')).toEqual(['Gym', 'Insurer']);
  });

  it('drops rules for a deleted category', async () => {
    const { groceries } = await seed();
    await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: groceries });
    const series = (
      await testApp.call('POST', '/recurring', {
        name: 'Shop',
        frequency: 'weekly',
        anchorDate: '2026-12-01',
        categoryId: groceries,
        query: queryOf([fuzzy('londis')]),
      })
    ).body;
    await testApp.call('DELETE', `/categories/${groceries}`);
    expect((await testApp.call('GET', '/rules')).body).toEqual([]);
    expect((await testApp.call('GET', '/recurring')).body[0]).toMatchObject({ id: series.id, categoryId: null });
  });
});

describe('recurring transactions', () => {
  it('links past matches, works out the next due date and filters transactions by it', async () => {
    const { rent, spend } = await seed();
    await spend('Landlord Ltd', -95_000, '2026-10-01');
    await spend('LANDLORD LTD', -95_000, '2026-11-01');
    const existing = (
      await testApp.call('POST', '/transactions', {
        accountId: (await testApp.call('GET', '/accounts')).body[0].id,
        date: '2026-12-01',
        payee: 'Landlord',
        amount: -95_000,
        categoryId: INCOME_CATEGORY_ID,
      })
    ).body;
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

    const linked = (await testApp.call('GET', `/transactions?q=${encodeURIComponent('schedule = Rent')}`)).body.items;
    expect(linked).toHaveLength(3);
    expect(linked.find((tx: { id: string }) => tx.id === existing.id).categoryId).toBe(INCOME_CATEGORY_ID);
    expect(linked.filter((tx: { categoryId: string }) => tx.categoryId === rent)).toHaveLength(2);

    const narrowed = await testApp.call('PATCH', `/recurring/${String(created.body.id)}`, {
      query: queryOf([fuzzy('landlord'), { type: 'date', from: '2026-11-01', to: null }, between(90_000, null)]),
    });
    expect(narrowed.body).toMatchObject({ matched: 2, nextDue: '2027-01-01' });
    const renamed = await testApp.call('PATCH', `/recurring/${String(created.body.id)}`, { name: 'Flat', frequency: 'quarterly' });
    expect(renamed.body).toMatchObject({ name: 'Flat', matched: 2, nextDue: '2027-03-01' });
    expect((await testApp.call('POST', '/rules/apply')).body).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('lists, reorders and deletes recurring transactions, keeping the transactions', async () => {
    const { spend } = await seed();
    await spend('Netflix', -1099);
    const netflix = (
      await testApp.call('POST', '/recurring', {
        name: 'Netflix',
        frequency: 'monthly',
        anchorDate: '2026-12-05',
        query: queryOf([fuzzy('netflix')]),
      })
    ).body;
    const gym = (
      await testApp.call('POST', '/recurring', {
        name: 'Gym',
        frequency: 'monthly',
        anchorDate: '2026-12-20',
        query: queryOf([fuzzy('gym')]),
      })
    ).body;
    expect(netflix).toMatchObject({ categoryId: null, matched: 1 });
    expect(gym).toMatchObject({ matched: 0, lastDate: null, lastAmount: null, nextDue: '2026-12-20' });
    const ordered = (await testApp.call('PUT', '/recurring/order', { ids: [gym.id, netflix.id] })).body;
    expect(ordered.map((series: { name: string }) => series.name)).toEqual(['Gym', 'Netflix']);
    expect((await testApp.call('DELETE', `/recurring/${String(netflix.id)}`)).status).toBe(200);
    expect((await testApp.call('GET', '/transactions')).body.items[0]).toMatchObject({ payee: 'Netflix', recurringId: null });
    expect((await testApp.call('DELETE', `/recurring/${String(netflix.id)}`)).status).toBe(404);
    expect((await testApp.call('PATCH', `/recurring/${String(netflix.id)}`, { name: 'x' })).status).toBe(404);
    expect((await testApp.call('PUT', '/recurring/order', { ids: ['missing'] })).status).toBe(404);
  });
});

describe('a schedule’s date', () => {
  const dateless = { name: 'Gym', frequency: 'monthly', query: queryOf([fuzzy('gym')]) };

  it('is needed to add a schedule, and can’t be taken away', async () => {
    expect((await testApp.call('POST', '/recurring', dateless)).status).toBe(400);
    expect((await testApp.call('POST', '/recurring', { ...dateless, anchorDate: null })).status).toBe(400);
    const { id } = (await testApp.call('POST', '/recurring', { ...dateless, anchorDate: '2026-12-11' })).body;
    expect((await testApp.call('PATCH', `/recurring/${String(id)}`, { anchorDate: null })).status).toBe(400);
    expect((await testApp.call('GET', '/recurring')).body[0]).toMatchObject({ anchorDate: '2026-12-11' });
  });

  it('can be given to one saved before it needed one, which can still be cancelled', async () => {
    const old = { ...dateless, categoryId: null, amount: null, anchorDate: null, nextDate: null, isSalary: false };
    const { id } = await testApp.repository.schedules.createRecurring(old as unknown as RecurringInput);
    expect((await testApp.call('GET', '/recurring')).body).toMatchObject([{ id, anchorDate: null }]);
    expect((await testApp.call('PATCH', `/recurring/${id}`, { query: `${dateless.query} and date <= 2027-03-01` })).status).toBe(200);
    expect((await testApp.call('PATCH', `/recurring/${id}`, { anchorDate: '2026-12-11' })).body).toMatchObject({ nextDue: '2026-12-11' });
  });
});

describe('bank imports', () => {
  it('categorises and links imported transactions, with rules ahead of payee history', async () => {
    const { groceries, rent } = await seed();
    await testApp.call('POST', '/rules', { name: 'Grocer', query: queryOf([fuzzy('grocer')]), categoryId: groceries });
    const series = (
      await testApp.call('POST', '/recurring', {
        name: 'Rent',
        frequency: 'monthly',
        anchorDate: '2026-12-01',
        categoryId: rent,
        query: queryOf([fuzzy('landlord')]),
      })
    ).body;
    const salary = (
      await testApp.call('POST', '/recurring', {
        name: 'Salary',
        frequency: 'monthly',
        anchorDate: '2026-11-28',
        query: queryOf([fuzzy('acme payroll')]),
      })
    ).body;
    const cash = (await testApp.call('GET', '/accounts')).body[0];
    await testApp.call('POST', '/transactions', {
      accountId: cash.id,
      date: '2026-11-01',
      payee: 'Grocer & Co',
      amount: -1,
      categoryId: rent,
    });

    const started = await testApp.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
    const auth = new URL(started.body.link);
    const callback = new URL((await testApp.monzoMock.request(`${auth.pathname}${auth.search}`)).headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');
    await testApp.call('POST', `/bank/links/${reference}/complete`, { code });
    const { accountIds } = (await testApp.call('POST', `/bank/links/${reference}/complete`, { code })).body;

    const imported = (await testApp.call('GET', `/transactions?accountId=${String(accountIds[0])}`)).body.items;
    const find = (payee: string) => imported.find((tx: { payee: string }) => tx.payee === payee);
    expect(find('Grocer & Co')).toMatchObject({ categoryId: groceries, recurringId: null });
    expect(find('Landlord Ltd')).toMatchObject({ categoryId: rent, recurringId: series.id });
    expect(find('ACME Payroll')).toMatchObject({ categoryId: null, recurringId: salary.id });
    expect(find('Starting balance')).toMatchObject({ categoryId: INCOME_CATEGORY_ID, recurringId: null });
  });
});

describe('explaining a category', () => {
  it('says which schedule, rule or earlier payment to the payee gave a transaction its category', async () => {
    const { groceries, snacks, rent, spend } = await seed();
    await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: snacks });
    await testApp.call('POST', '/recurring', {
      name: 'Big shop',
      frequency: 'weekly',
      anchorDate: '2026-12-01',
      categoryId: groceries,
      query: queryOf([between(5000, 10_000)]),
    });
    const shop = await spend('Londis', -6000);
    await testApp.call('POST', '/rules/apply');
    const shopWhy = (await testApp.call('GET', `/transactions/${String(shop.id)}/category-explanation`)).body;
    expect(shopWhy).toMatchObject({
      categoryId: groceries,
      source: 'schedule',
      schedules: [{ name: 'Big shop', outcome: 'sets-category' }],
      rules: [{ name: 'Londis', outcome: 'schedule-first' }],
    });

    await spend('Corner Shop', -300, '2026-11-01');
    const earlier = await spend('Corner Shop', -300, '2026-11-02');
    await testApp.call('PATCH', `/transactions/${String(earlier.id)}`, { categoryId: rent });
    const later = await spend('Corner Shop', -300, '2026-12-05');
    await testApp.call('PATCH', `/transactions/${String(later.id)}`, { categoryId: snacks });
    const corner = await spend('corner shop', -300);
    await testApp.call('PATCH', `/transactions/${String(corner.id)}`, { categoryId: rent });
    expect((await testApp.call('GET', `/transactions/${String(corner.id)}/category-explanation`)).body).toMatchObject({
      payeeCategoryId: rent,
      source: 'hand',
    });
    expect((await testApp.call('GET', `/transactions/${String(earlier.id)}/category-explanation`)).body).toMatchObject({
      payeeCategoryId: null,
    });
    expect((await testApp.call('GET', '/transactions/missing/category-explanation')).status).toBe(404);
  });
});

describe('categories you choose and categories rules give', () => {
  it('lets rules and schedules replace any category but one you chose, until you choose none', async () => {
    const { groceries, snacks, rent, account, spend } = await seed();
    const ruled = await spend('Londis', -400);
    const mine = (
      await testApp.call('POST', '/transactions', {
        accountId: account.id,
        date: '2026-12-01',
        payee: 'Londis',
        amount: -500,
        categoryId: rent,
      })
    ).body;
    expect(mine.categoryByHand).toBe(true);
    const rule = (await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: snacks })).body;
    expect((await testApp.call('POST', '/rules/apply')).body).toMatchObject({ categorised: 1 });

    await testApp.call('POST', '/recurring', {
      name: 'Shop',
      frequency: 'weekly',
      anchorDate: '2026-12-01',
      categoryId: groceries,
      query: queryOf([fuzzy('londis')]),
    });
    const get = async (id: string) => (await testApp.call('GET', `/transactions/${id}/category-explanation`)).body;
    expect(await get(ruled.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });
    expect(await get(mine.id)).toMatchObject({ categoryId: rent, source: 'hand' });

    expect((await testApp.call('PATCH', `/transactions/${String(ruled.id)}`, {})).body).toMatchObject({
      categoryId: groceries,
      categoryByHand: false,
    });

    await testApp.call('PATCH', `/transactions/${String(ruled.id)}`, { categoryId: rent });
    await testApp.call('PATCH', `/rules/${String(rule.id)}`, { categoryId: groceries });
    await testApp.call('POST', '/rules/apply');
    expect(await get(ruled.id)).toMatchObject({ categoryId: rent, source: 'hand' });
    await testApp.call('POST', '/transactions/bulk', { ids: [ruled.id, mine.id], categoryId: null });
    expect((await testApp.call('POST', '/rules/apply')).body).toMatchObject({ categorised: 2 });
    expect(await get(mine.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });

    await testApp.call('PUT', `/transactions/${String(mine.id)}/splits`, {
      splits: [
        { categoryId: rent, amount: -200 },
        { categoryId: snacks, amount: -300 },
      ],
    });
    expect((await testApp.call('GET', `/transactions/${String(mine.id)}/category-explanation`)).body).toMatchObject({ source: 'split' });
    await testApp.call('PUT', `/transactions/${String(mine.id)}/splits`, { splits: [] });
    await testApp.call('POST', '/rules/apply');
    expect(await get(mine.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });
  });

  it('gives pending payments the rules’ category in place of another, but not one you chose', async () => {
    const { groceries, snacks, account } = await seed();
    await testApp.repository.pending.replacePending(account.id, [
      { importId: 'p1', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: groceries },
      { importId: 'p2', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: snacks },
      { importId: 'p3', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: null },
    ]);
    await testApp.call('PUT', `/pending/${String(account.id)}/p3`, { categoryId: groceries, transferAccountId: null });
    await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: snacks });
    expect((await testApp.call('POST', '/rules/apply')).body).toMatchObject({ categorised: 1 });
    const pending = (await testApp.call('GET', '/pending')).body;
    expect(
      Object.fromEntries(pending.map((payment: { importId: string; categoryId: string }) => [payment.importId, payment.categoryId])),
    ).toEqual({
      p1: snacks,
      p2: snacks,
      p3: groceries,
    });
  });
});
