import { INCOME_CATEGORY_ID, conditionsToQuery, type Condition, type RecurringInput } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;

beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.close();
});

const fuzzy = (value: string) => ({ type: 'text', field: 'payee', operator: 'fuzzy', value });
const between = (min: number | null, max: number | null) => ({ type: 'amount', direction: 'outflow', min, max });

async function seed() {
  const group = (await t.call('POST', '/groups', { name: 'Spending' })).body;
  const category = async (name: string) => (await t.call('POST', '/categories', { groupId: group.id, name })).body.id as string;
  const account = (await t.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
  const spend = async (payee: string, amount: number, date = '2026-12-01') =>
    (await t.call('POST', '/transactions', { accountId: account.id, date, payee, amount })).body;
  return { groceries: await category('Groceries'), snacks: await category('Snacks'), rent: await category('Rent'), account, spend };
}

describe('rules', () => {
  it('creates, lists, edits, reorders and deletes rules', async () => {
    const { groceries, snacks } = await seed();
    const first = await t.call('POST', '/rules', { name: 'Londis', query: q([fuzzy('londis')]), categoryId: groceries });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ name: 'Londis', enabled: true, sortOrder: 1, categoryId: groceries });
    const second = (await t.call('POST', '/rules', { name: 'Small', query: q([between(null, 500)]), categoryId: snacks })).body;
    expect(second.sortOrder).toBe(2);

    const edited = await t.call('PATCH', `/rules/${String(first.body.id)}`, { enabled: false, name: 'Londis shop' });
    expect(edited.body).toMatchObject({ enabled: false, name: 'Londis shop' });

    const reordered = (await t.call('PUT', '/rules/order', { ids: [second.id] })).body;
    expect(reordered.map((rule: { name: string }) => rule.name)).toEqual(['Small', 'Londis shop']);
    expect((await t.call('GET', '/rules')).body.map((rule: { sortOrder: number }) => rule.sortOrder)).toEqual([1, 2]);

    expect((await t.call('DELETE', `/rules/${String(second.id)}`)).status).toBe(200);
    expect((await t.call('GET', '/rules')).body).toHaveLength(1);
  });

  it('checks rule input', async () => {
    expect((await t.call('POST', '/rules', { name: 'x', query: q([]), categoryId: INCOME_CATEGORY_ID })).status).toBe(400);
    expect((await t.call('POST', '/rules', { name: 'x', query: q([fuzzy('a')]), categoryId: 'missing' })).status).toBe(404);
    expect((await t.call('POST', '/rules', { name: 'x', query: q([fuzzy('a')]), categoryId: INCOME_CATEGORY_ID })).status).toBe(201);
    expect((await t.call('PATCH', '/rules/missing', { name: 'y' })).status).toBe(404);
    expect((await t.call('DELETE', '/rules/missing')).status).toBe(404);
    expect((await t.call('PUT', '/rules/order', { ids: ['missing'] })).status).toBe(404);
  });

  it('applies the first matching rule to uncategorised transactions, and previews matches', async () => {
    const { groceries, snacks, spend } = await seed();
    await t.call('POST', '/rules', { name: 'Small Londis', query: q([fuzzy('londis'), between(null, 500)]), categoryId: snacks });
    await t.call('POST', '/rules', { name: 'Londis', query: q([fuzzy('londis')]), categoryId: groceries });
    const big = await spend('LONDIS 1234', -2599);
    const small = await spend('LONDS LDN', -350);
    const other = await spend('Tesco', -2000);
    const kept = (
      await t.call('POST', '/transactions', {
        accountId: big.accountId,
        date: '2026-12-02',
        payee: 'Londis',
        amount: -100,
        categoryId: groceries,
      })
    ).body;

    const preview = await t.call('POST', '/rules/preview', { query: q([fuzzy('londis')]) });
    expect(preview.body.count).toBe(3);
    expect(preview.body.examples[0].id).toBe(kept.id);
    // Queries can name categories and accounts.
    expect((await t.call('POST', '/rules/preview', { query: 'category = groceries and amount < 2' })).body.count).toBe(1);
    expect((await t.call('POST', '/rules/preview', { query: 'payee = (' })).status).toBe(400);

    expect((await t.call('POST', '/rules/apply')).body).toEqual({ categorised: 2, linked: 0, renamed: 0, memos: 0 });
    const byId = new Map(
      (await t.call('GET', '/transactions')).body.items.map((tx: { id: string; categoryId: string }) => [tx.id, tx.categoryId]),
    );
    expect(byId.get(big.id)).toBe(groceries);
    expect(byId.get(small.id)).toBe(snacks);
    expect(byId.get(other.id)).toBeNull();
    expect(byId.get(kept.id)).toBe(groceries);
    // Nothing left to do the second time.
    expect((await t.call('POST', '/rules/apply')).body).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('renames and categorises with one rule, renaming ones that already have a category', async () => {
    const { groceries, snacks, account, spend } = await seed();
    const plain = await spend('Abm Catering LTD - Zen', -265);
    const kept = (
      await t.call('POST', '/transactions', {
        accountId: account.id,
        date: '2026-12-01',
        payee: 'Abm Catering LTD - Zen',
        amount: -115,
        categoryId: groceries,
      })
    ).body;
    await t.call('POST', '/rules', { name: 'Eats', query: q([fuzzy('Abm Catering LTD - Zen')]), categoryId: snacks, payee: 'Eats' });
    expect((await t.call('POST', '/rules/apply')).body).toEqual({ categorised: 1, linked: 0, renamed: 2, memos: 0 });
    const byId = new Map((await t.call('GET', '/transactions')).body.items.map((tx: { id: string }) => [tx.id, tx]));
    expect(byId.get(plain.id)).toMatchObject({ payee: 'Eats', categoryId: snacks });
    // Its own category stays.
    expect(byId.get(kept.id)).toMatchObject({ payee: 'Eats', categoryId: groceries });
    expect((await t.call('POST', '/rules/apply')).body).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('sets memos, apart from ones you typed yourself', async () => {
    const { groceries, account, spend } = await seed();
    const memoOf = async (id: string) =>
      (await t.call('GET', '/transactions')).body.items.find((tx: { id: string }) => tx.id === id) as { memo: string; memoByHand: boolean };
    const plain = await spend('Odeon', -900);
    const typed = (
      await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', payee: 'Odeon', amount: -800, memo: 'With Sam' })
    ).body;
    expect([plain.memoByHand, typed.memoByHand]).toEqual([false, true]);
    const rule = (await t.call('POST', '/rules', { name: 'Film', query: 'payee ~ odeon', memo: 'Film night', categoryId: groceries })).body;
    expect(rule).toMatchObject({ memo: 'Film night', payee: null });
    expect((await t.call('POST', '/rules/apply')).body).toEqual({ categorised: 2, linked: 0, renamed: 0, memos: 1 });
    expect(await memoOf(plain.id)).toMatchObject({ memo: 'Film night', memoByHand: false });
    expect(await memoOf(typed.id)).toMatchObject({ memo: 'With Sam', memoByHand: true });
    expect((await t.call('POST', '/rules/apply')).body).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });

    // Saving the edit form without touching the memo leaves it the rule's.
    await t.call('PATCH', `/transactions/${String(plain.id)}`, { memo: 'Film night', note: 'x' });
    expect(await memoOf(plain.id)).toMatchObject({ memoByHand: false });
    await t.call('PATCH', `/transactions/${String(plain.id)}`, { memo: 'Alone' });
    // Clearing one you typed hands it back to the rules.
    await t.call('PATCH', `/transactions/${String(typed.id)}`, { memo: '' });
    expect((await t.call('POST', '/rules/apply')).body).toMatchObject({ memos: 1 });
    expect(await memoOf(plain.id)).toMatchObject({ memo: 'Alone', memoByHand: true });
    expect(await memoOf(typed.id)).toMatchObject({ memo: 'Film night', memoByHand: false });

    // The rule still sets the memo once its category is deleted, and has to do something.
    await t.call('DELETE', `/categories/${groceries}`);
    expect((await t.call('GET', '/rules')).body).toEqual([expect.objectContaining({ id: rule.id, memo: 'Film night', categoryId: null })]);
    expect((await t.call('PATCH', `/rules/${String(rule.id)}`, { memo: null })).status).toBe(400);
    expect((await t.call('PATCH', `/rules/${String(rule.id)}`, { memo: '' })).body).toMatchObject({ memo: '' });
    expect((await t.call('POST', '/rules/apply')).body).toMatchObject({ memos: 1 });
    expect(await memoOf(typed.id)).toMatchObject({ memo: '' });
  });

  it('changes the category of everything a rule matches, when asked, but not splits or transfers', async () => {
    const { groceries, snacks, rent, account, spend } = await seed();
    const categorised = async (payee: string, categoryId: string) =>
      (await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-02', payee, amount: -1200, categoryId })).body;
    // Given groceries by a rule since gone; one you chose yourself stays.
    const wrong = await spend('Bee Barbers', -1200);
    const old = (await t.call('POST', '/rules', { name: 'Old', query: q([fuzzy('bee barbers')]), categoryId: groceries })).body;
    await t.call('POST', '/rules/apply');
    await t.call('DELETE', `/rules/${String(old.id)}`);
    const mine = await categorised('Bee Barbers', groceries);
    const right = await categorised('Bee Barbers', snacks);
    const other = await categorised('Bee Network', groceries);
    const split = await spend('Bee Barbers', -3000);
    await t.call('PUT', `/transactions/${String(split.id)}/splits`, {
      splits: [
        { categoryId: rent, amount: -1000 },
        { categoryId: groceries, amount: -2000 },
      ],
    });
    const savings = (await t.call('POST', '/accounts', { name: 'Savings', type: 'savings' })).body;
    const moved = await spend('Bee Barbers', -500);
    await t.call('PATCH', `/transactions/${String(moved.id)}`, { transferAccountId: savings.id });
    const rule = (
      await t.call('POST', '/rules', {
        name: 'Barbers',
        query: q([{ ...fuzzy('bee network'), not: true }, { ...fuzzy('bee barbers') }]),
        categoryId: snacks,
      })
    ).body;

    expect((await t.call('POST', `/rules/${String(rule.id)}/recategorise`)).body).toEqual({ recategorised: 1 });
    const byId = new Map((await t.call('GET', '/transactions')).body.items.map((tx: { id: string }) => [tx.id, tx]));
    expect(byId.get(wrong.id)).toMatchObject({ categoryId: snacks });
    expect(byId.get(right.id)).toMatchObject({ categoryId: snacks });
    expect(byId.get(mine.id)).toMatchObject({ categoryId: groceries, categoryByHand: true });
    expect(byId.get(other.id)).toMatchObject({ categoryId: groceries });
    expect(byId.get(split.id)).toMatchObject({ categoryId: 'split' });
    expect(byId.get(moved.id)).toMatchObject({ transferAccountId: savings.id });

    // A rule that only renames, or none at all, changes nothing.
    const rename = (await t.call('POST', '/rules', { name: 'Name', query: q([fuzzy('bee')]), payee: 'Bee' })).body;
    expect((await t.call('POST', `/rules/${String(rename.id)}/recategorise`)).body).toEqual({ recategorised: 0 });
    expect((await t.call('POST', '/rules/missing/recategorise')).body).toEqual({ recategorised: 0 });
  });

  it('suggests schedules for repeating payments, until one is set up or dismissed', async () => {
    const { spend } = await seed();
    for (const date of ['2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05']) await spend('Netflix', -1099, date);
    for (const date of ['2026-10-01', '2026-11-01', '2026-12-01']) await spend('Gym', -3000, date);
    const [netflix, gym] = (await t.call('GET', '/recurring/suggestions')).body;
    expect(netflix).toMatchObject({ name: 'Netflix', frequency: 'monthly', amount: -1099, count: 4, nextDate: '2027-01-05' });
    expect(gym).toMatchObject({ name: 'Gym' });

    expect((await t.call('POST', '/recurring/suggestions/dismiss', { key: gym.key })).status).toBe(200);
    await t.call('POST', '/recurring/suggestions/dismiss', { key: gym.key });
    await t.call('POST', '/recurring', {
      name: 'Netflix',
      frequency: 'monthly',
      query: netflix.query,
      amount: netflix.amount,
      anchorDate: netflix.lastDate,
    });
    expect((await t.call('GET', '/recurring/suggestions')).body).toEqual([]);
    expect((await t.call('POST', '/recurring/suggestions/dismiss', { key: '' })).status).toBe(400);
  });

  it('keeps each scan for the day, and looks only at the last six months for the home page', async () => {
    const { spend } = await seed();
    // A yearly payment that began years ago, and a monthly one that began lately.
    for (const date of ['2024-11-20', '2025-11-20', '2026-11-20']) await spend('Insurer', -30000, date);
    for (const date of ['2026-10-03', '2026-11-03', '2026-12-03']) await spend('Spotify', -1199, date);
    const names = async (scope: string) =>
      (await t.call('GET', `/recurring/suggestions?scope=${scope}`)).body.map((suggestion: { name: string }) => suggestion.name);
    expect(await names('recent')).toEqual(['Spotify']);
    expect(await names('all')).toEqual(['Spotify', 'Insurer']);
    expect((await t.call('GET', '/recurring/suggestions?scope=soon')).status).toBe(400);

    // What comes in later the same day waits for tomorrow's scan.
    for (const date of ['2026-10-10', '2026-11-10', '2026-12-10']) await spend('Gym', -3000, date);
    expect(await names('recent')).toEqual(['Spotify']);
    t.setNow(new Date(Date.parse('2026-12-16T09:00:00Z')));
    expect(await names('recent')).toEqual(['Gym', 'Spotify']);
    expect(await names('all')).toEqual(['Gym', 'Spotify', 'Insurer']);

    // A new schedule hides what it covers straight away, without scanning again.
    const spotify = (await t.call('GET', '/recurring/suggestions?scope=recent')).body[1];
    for (const date of ['2026-10-12', '2026-11-12', '2026-12-12']) await spend('Cinema', -1500, date);
    await t.call('POST', '/recurring', {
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
    await t.call('POST', '/rules', { name: 'Londis', query: q([fuzzy('londis')]), categoryId: groceries });
    const series = (
      await t.call('POST', '/recurring', {
        name: 'Shop',
        frequency: 'weekly',
        anchorDate: '2026-12-01',
        categoryId: groceries,
        query: q([fuzzy('londis')]),
      })
    ).body;
    await t.call('DELETE', `/categories/${groceries}`);
    expect((await t.call('GET', '/rules')).body).toEqual([]);
    expect((await t.call('GET', '/recurring')).body[0]).toMatchObject({ id: series.id, categoryId: null });
  });
});

describe('recurring transactions', () => {
  it('links past matches, works out the next due date and filters transactions by it', async () => {
    const { rent, spend } = await seed();
    await spend('Landlord Ltd', -95000, '2026-10-01');
    await spend('LANDLORD LTD', -95000, '2026-11-01');
    const existing = (
      await t.call('POST', '/transactions', {
        accountId: (await t.call('GET', '/accounts')).body[0].id,
        date: '2026-12-01',
        payee: 'Landlord',
        amount: -95000,
        categoryId: INCOME_CATEGORY_ID,
      })
    ).body;
    await spend('Landlord Ltd', -500, '2026-11-15');

    const created = await t.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      anchorDate: '2026-12-01',
      categoryId: rent,
      query: q([fuzzy('landlord'), between(90000, 100000)]),
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Rent', matched: 3, lastDate: '2026-12-01', lastAmount: -95000, nextDue: '2027-01-01' });

    const linked = (await t.call('GET', `/transactions?q=${encodeURIComponent('schedule = Rent')}`)).body.items;
    expect(linked).toHaveLength(3);
    // Rent fills in missing categories but leaves ones you chose.
    expect(linked.find((tx: { id: string }) => tx.id === existing.id).categoryId).toBe(INCOME_CATEGORY_ID);
    expect(linked.filter((tx: { categoryId: string }) => tx.categoryId === rent)).toHaveLength(2);

    // Narrowing the conditions relinks.
    const narrowed = await t.call('PATCH', `/recurring/${String(created.body.id)}`, {
      query: q([fuzzy('landlord'), { type: 'date', from: '2026-11-01', to: null }, between(90000, null)]),
    });
    expect(narrowed.body).toMatchObject({ matched: 2, nextDue: '2027-01-01' });
    const renamed = await t.call('PATCH', `/recurring/${String(created.body.id)}`, { name: 'Flat', frequency: 'quarterly' });
    expect(renamed.body).toMatchObject({ name: 'Flat', matched: 2, nextDue: '2027-03-01' });
    // Everything is already linked or categorised, so applying changes nothing.
    expect((await t.call('POST', '/rules/apply')).body).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('lists, reorders and deletes recurring transactions, keeping the transactions', async () => {
    const { spend } = await seed();
    await spend('Netflix', -1099);
    const netflix = (
      await t.call('POST', '/recurring', { name: 'Netflix', frequency: 'monthly', anchorDate: '2026-12-05', query: q([fuzzy('netflix')]) })
    ).body;
    const gym = (
      await t.call('POST', '/recurring', { name: 'Gym', frequency: 'monthly', anchorDate: '2026-12-20', query: q([fuzzy('gym')]) })
    ).body;
    expect(netflix).toMatchObject({ categoryId: null, matched: 1 });
    expect(gym).toMatchObject({ matched: 0, lastDate: null, lastAmount: null, nextDue: '2026-12-20' });
    const ordered = (await t.call('PUT', '/recurring/order', { ids: [gym.id, netflix.id] })).body;
    expect(ordered.map((series: { name: string }) => series.name)).toEqual(['Gym', 'Netflix']);
    expect((await t.call('DELETE', `/recurring/${String(netflix.id)}`)).status).toBe(200);
    expect((await t.call('GET', '/transactions')).body.items[0]).toMatchObject({ payee: 'Netflix', recurringId: null });
    expect((await t.call('DELETE', `/recurring/${String(netflix.id)}`)).status).toBe(404);
    expect((await t.call('PATCH', `/recurring/${String(netflix.id)}`, { name: 'x' })).status).toBe(404);
    expect((await t.call('PUT', '/recurring/order', { ids: ['missing'] })).status).toBe(404);
  });
});

describe('a schedule’s date', () => {
  const dateless = { name: 'Gym', frequency: 'monthly', query: q([fuzzy('gym')]) };

  it('is needed to add a schedule, and can’t be taken away', async () => {
    expect((await t.call('POST', '/recurring', dateless)).status).toBe(400);
    expect((await t.call('POST', '/recurring', { ...dateless, anchorDate: null })).status).toBe(400);
    const { id } = (await t.call('POST', '/recurring', { ...dateless, anchorDate: '2026-12-11' })).body;
    expect((await t.call('PATCH', `/recurring/${String(id)}`, { anchorDate: null })).status).toBe(400);
    expect((await t.call('GET', '/recurring')).body[0]).toMatchObject({ anchorDate: '2026-12-11' });
  });

  it('can be given to one saved before it needed one, which can still be cancelled', async () => {
    const old = { ...dateless, categoryId: null, amount: null, anchorDate: null, nextDate: null, isSalary: false };
    const { id } = await t.repository.schedules.createRecurring(old as unknown as RecurringInput);
    expect((await t.call('GET', '/recurring')).body).toMatchObject([{ id, anchorDate: null }]);
    expect((await t.call('PATCH', `/recurring/${id}`, { query: `${dateless.query} and date <= 2027-03-01` })).status).toBe(200);
    expect((await t.call('PATCH', `/recurring/${id}`, { anchorDate: '2026-12-11' })).body).toMatchObject({ nextDue: '2026-12-11' });
  });
});

describe('bank imports', () => {
  it('categorises and links imported transactions, with rules ahead of payee history', async () => {
    const { groceries, rent } = await seed();
    await t.call('POST', '/rules', { name: 'Grocer', query: q([fuzzy('grocer')]), categoryId: groceries });
    const series = (
      await t.call('POST', '/recurring', {
        name: 'Rent',
        frequency: 'monthly',
        anchorDate: '2026-12-01',
        categoryId: rent,
        query: q([fuzzy('landlord')]),
      })
    ).body;
    const salary = (
      await t.call('POST', '/recurring', {
        name: 'Salary',
        frequency: 'monthly',
        anchorDate: '2026-11-28',
        query: q([fuzzy('acme payroll')]),
      })
    ).body;
    // History would put the grocer under Rent, but the rule wins.
    const cash = (await t.call('GET', '/accounts')).body[0];
    await t.call('POST', '/transactions', { accountId: cash.id, date: '2026-11-01', payee: 'Grocer & Co', amount: -1, categoryId: rent });

    const started = await t.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
    const auth = new URL(started.body.link);
    const callback = new URL((await t.monzoMock.request(`${auth.pathname}${auth.search}`)).headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');
    await t.call('POST', `/bank/links/${reference}/complete`, { code });
    const { accountIds } = (await t.call('POST', `/bank/links/${reference}/complete`, { code })).body;

    const imported = (await t.call('GET', `/transactions?accountId=${String(accountIds[0])}`)).body.items;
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
    await t.call('POST', '/rules', { name: 'Londis', query: q([fuzzy('londis')]), categoryId: snacks });
    await t.call('POST', '/recurring', {
      name: 'Big shop',
      frequency: 'weekly',
      anchorDate: '2026-12-01',
      categoryId: groceries,
      query: q([between(5000, 10000)]),
    });
    const shop = await spend('Londis', -6000);
    await t.call('POST', '/rules/apply');
    const shopWhy = (await t.call('GET', `/transactions/${String(shop.id)}/category-explanation`)).body;
    expect(shopWhy).toMatchObject({
      categoryId: groceries,
      source: 'schedule',
      schedules: [{ name: 'Big shop', outcome: 'sets-category' }],
      rules: [{ name: 'Londis', outcome: 'schedule-first' }],
    });

    // The payee's last category, from an earlier payment, but not from a later one or itself.
    await spend('Corner Shop', -300, '2026-11-01');
    const earlier = await spend('Corner Shop', -300, '2026-11-02');
    await t.call('PATCH', `/transactions/${String(earlier.id)}`, { categoryId: rent });
    const later = await spend('Corner Shop', -300, '2026-12-05');
    await t.call('PATCH', `/transactions/${String(later.id)}`, { categoryId: snacks });
    const corner = await spend('corner shop', -300);
    await t.call('PATCH', `/transactions/${String(corner.id)}`, { categoryId: rent });
    expect((await t.call('GET', `/transactions/${String(corner.id)}/category-explanation`)).body).toMatchObject({
      payeeCategoryId: rent,
      source: 'hand',
    });
    expect((await t.call('GET', `/transactions/${String(earlier.id)}/category-explanation`)).body).toMatchObject({ payeeCategoryId: null });
    expect((await t.call('GET', '/transactions/missing/category-explanation')).status).toBe(404);
  });
});

describe('categories you choose and categories rules give', () => {
  it('lets rules and schedules replace any category but one you chose, until you choose none', async () => {
    const { groceries, snacks, rent, account, spend } = await seed();
    const ruled = await spend('Londis', -400);
    const mine = (
      await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', payee: 'Londis', amount: -500, categoryId: rent })
    ).body;
    expect(mine.categoryByHand).toBe(true);
    const rule = (await t.call('POST', '/rules', { name: 'Londis', query: q([fuzzy('londis')]), categoryId: snacks })).body;
    expect((await t.call('POST', '/rules/apply')).body).toMatchObject({ categorised: 1 });

    // A schedule's category comes first, and replaces the rule's straight away.
    await t.call('POST', '/recurring', {
      name: 'Shop',
      frequency: 'weekly',
      anchorDate: '2026-12-01',
      categoryId: groceries,
      query: q([fuzzy('londis')]),
    });
    const get = async (id: string) => (await t.call('GET', `/transactions/${id}/category-explanation`)).body;
    expect(await get(ruled.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });
    expect(await get(mine.id)).toMatchObject({ categoryId: rent, source: 'hand' });

    // Changing nothing changes nothing.
    expect((await t.call('PATCH', `/transactions/${String(ruled.id)}`, {})).body).toMatchObject({
      categoryId: groceries,
      categoryByHand: false,
    });

    // Changed by hand, it stays; choosing no category hands it back.
    await t.call('PATCH', `/transactions/${String(ruled.id)}`, { categoryId: rent });
    await t.call('PATCH', `/rules/${String(rule.id)}`, { categoryId: groceries });
    await t.call('POST', '/rules/apply');
    expect(await get(ruled.id)).toMatchObject({ categoryId: rent, source: 'hand' });
    await t.call('POST', '/transactions/bulk', { ids: [ruled.id, mine.id], categoryId: null });
    expect((await t.call('POST', '/rules/apply')).body).toMatchObject({ categorised: 2 });
    expect(await get(mine.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });

    // A split is yours too; undoing it hands it back.
    await t.call('PUT', `/transactions/${String(mine.id)}/splits`, {
      splits: [
        { categoryId: rent, amount: -200 },
        { categoryId: snacks, amount: -300 },
      ],
    });
    expect((await t.call('GET', `/transactions/${String(mine.id)}/category-explanation`)).body).toMatchObject({ source: 'split' });
    await t.call('PUT', `/transactions/${String(mine.id)}/splits`, { splits: [] });
    await t.call('POST', '/rules/apply');
    expect(await get(mine.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });
  });

  it('gives pending payments the rules’ category in place of another, but not one you chose', async () => {
    const { groceries, snacks, account } = await seed();
    await t.repository.pending.replacePending(account.id, [
      { importId: 'p1', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: groceries },
      { importId: 'p2', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: snacks },
      { importId: 'p3', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: null },
    ]);
    await t.call('PUT', `/pending/${String(account.id)}/p3`, { categoryId: groceries, transferAccountId: null });
    await t.call('POST', '/rules', { name: 'Londis', query: q([fuzzy('londis')]), categoryId: snacks });
    expect((await t.call('POST', '/rules/apply')).body).toMatchObject({ categorised: 1 });
    const pending = (await t.call('GET', '/pending')).body;
    expect(
      Object.fromEntries(pending.map((payment: { importId: string; categoryId: string }) => [payment.importId, payment.categoryId])),
    ).toEqual({
      p1: snacks,
      p2: snacks,
      p3: groceries,
    });
  });
});
