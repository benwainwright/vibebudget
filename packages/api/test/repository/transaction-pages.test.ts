import { describe, expect, it } from 'vitest';
import { add, category, seeded, split, testApp } from '#test/support/review-fixes-fixtures.ts';

const list = (query: string) => testApp.call.body('GET', `/transactions?${query}`);

const encoded = (parts: unknown) => Buffer.from(JSON.stringify(parts)).toString('base64url');

const on = (day: number, payee: string) =>
  add({
    accountId: seeded.current,
    date: `2026-12-${String(day).padStart(2, '0')}`,
    amount: -100 * day,
    payee,
  });

const everyPage = async (query: string) => {
  const pages: string[][] = [];
  let after: string | null = '';
  while (after !== null) {
    const page: { items: { payee: string }[]; nextCursor: string | null } = await list(
      `${query}${after}`,
    );
    pages.push(page.items.map(({ payee }) => payee));
    after = page.nextCursor === null ? null : `&cursor=${page.nextCursor}`;
  }
  return pages;
};

describe('pages of transactions', () => {
  it.each([
    { order: 'newest first', sorting: '', pages: [['e', 'd'], ['c', 'b'], ['a']] },
    {
      order: 'oldest first',
      sorting: 'sort=date&order=asc&',
      pages: [['a', 'b'], ['c', 'd'], ['e']],
    },
    {
      order: 'by payee, last first',
      sorting: 'sort=payee&order=desc&',
      pages: [['e', 'd'], ['c', 'b'], ['a']],
    },
  ])('list each transaction once, $order', async ({ sorting, pages }) => {
    for (const [index, payee] of ['a', 'b', 'c', 'd', 'e'].entries()) {
      await on(index + 1, payee);
    }
    expect(await everyPage(`${sorting}limit=2`)).toEqual(pages);
  });

  it('end with the last full page', async () => {
    await on(1, 'a');
    await on(2, 'b');
    expect(await list('limit=2')).toHaveProperty('nextCursor', null);
  });

  it('newest first, go on from the last one seen when another arrives', async () => {
    await on(1, 'a');
    await on(2, 'b');
    const { nextCursor } = await list('limit=1');
    await on(3, 'c');
    const { items } = await list(`limit=1&cursor=${String(nextCursor)}`);
    expect(items.map(({ payee }) => payee)).toEqual(['a']);
  });

  it.each([
    {
      order: 'newest first',
      sorting: '',
      places: [[1], ['2026-12-01', 'x'], ['2026-12-01', 1, 'x'], [1, 2, 3], 'x', null],
    },
    {
      order: 'by payee',
      sorting: 'sort=payee&',
      places: [[0], [-1], [1.5], ['1'], [1, 2], ['2026-12-01', '2026-12-01', 'x'], []],
    },
  ])('refuse a made-up place to go on from, $order', async ({ sorting, places }) => {
    for (const place of places) {
      expect(
        await testApp.call.status('GET', `/transactions?${sorting}cursor=${encoded(place)}`),
      ).toBe(400);
    }
  });
});

describe('the newest transactions', () => {
  it('keep only what still needs a category beyond the number asked for', async () => {
    const food = await category('Food');
    const { pending, transactions } = testApp.repository;
    await testApp.call('PUT', `/budget/2026-12/categories/${food.id}`, { amount: 100 });
    await add({
      accountId: seeded.current,
      date: '2026-12-12',
      amount: -1,
      payee: 'newest',
      extra: { categoryId: food.id },
    });
    await add({
      accountId: seeded.current,
      date: '2026-12-02',
      amount: -1,
      payee: 'old, sorted',
      extra: { categoryId: food.id },
    });
    await on(3, 'old, unsorted');
    const payment = { date: '2026-12-05', amount: -1, memo: '' };
    await pending.replacePending(seeded.current, [
      { ...payment, importId: 'p1', payee: 'pending, sorted', categoryId: food.id },
      { ...payment, importId: 'p2', payee: 'pending, unsorted' },
    ]);
    const recent = await transactions.recentTransactions(1, '2026-12-14');
    expect(recent.map(({ payee }) => payee)).toEqual([
      'newest',
      'pending, unsorted',
      'old, unsorted',
    ]);
  });
});

const change = (id: string, changes: Record<string, unknown>) =>
  testApp.call.body('PATCH', `/transactions/${id}`, changes);
const create = (extra: Record<string, unknown> = {}) =>
  testApp.call.body('POST', '/transactions', {
    accountId: seeded.current,
    date: '2026-12-10',
    amount: -300,
    payee: 'Shop',
    ...extra,
  });

describe('changes to a transaction', () => {
  it('remember a category chosen by hand, until it’s taken away', async () => {
    const food = await category('Food');
    expect(await create()).toHaveProperty('categoryByHand', false);
    const shop = await create({ categoryId: food.id });
    expect(shop).toHaveProperty('categoryByHand', true);
    expect(await change(shop.id, { payee: 'Corner shop' })).toMatchObject({
      categoryId: food.id,
      categoryByHand: true,
    });
    expect(await change(shop.id, { categoryId: null })).toHaveProperty('categoryByHand', false);
    expect(await change(shop.id, { payee: 'Shop' })).toHaveProperty('categoryByHand', false);
    expect(await change(shop.id, { categoryId: food.id })).toHaveProperty('categoryByHand', true);
  });

  it('remember a memo typed by hand, until it’s cleared', async () => {
    expect(await create()).toHaveProperty('memoByHand', false);
    const shop = await create({ memo: 'milk' });
    expect(shop).toHaveProperty('memoByHand', true);
    expect(await change(shop.id, { amount: -400 })).toHaveProperty('memoByHand', true);
    expect(await change(shop.id, { memo: '' })).toHaveProperty('memoByHand', false);
    expect(await change(shop.id, { memo: '' })).toHaveProperty('memoByHand', false);
    expect(await change(shop.id, { memo: 'eggs' })).toHaveProperty('memoByHand', true);
  });

  it('leave nothing behind when a transfer can’t be made', async () => {
    const fields = { accountId: seeded.current, date: '2026-12-10', amount: -300, payee: 'Move' };
    expect(
      await testApp.call.status('POST', '/transactions', {
        ...fields,
        transferAccountId: seeded.current,
      }),
    ).toBe(400);
    expect(
      await testApp.call.status('POST', '/transactions', {
        ...fields,
        transferAccountId: 'missing',
      }),
    ).toBe(404);
    expect(await list(`accountId=${seeded.current}`)).toHaveProperty('items', []);
  });

  it('undo a split when it becomes a transfer, and take its parts away', async () => {
    const food = await category('Food');
    const shop = await create();
    await split(shop.id, [
      { categoryId: food.id, amount: -100 },
      { categoryId: 'transfer', transferAccountId: seeded.savings, amount: -200 },
    ]);
    expect(await list(`accountId=${seeded.savings}`)).toHaveProperty('items.length', 1);
    await change(shop.id, { transferAccountId: seeded.cash });
    expect(await list(`accountId=${seeded.savings}`)).toHaveProperty('items', []);
    expect(await change(shop.id, { categoryId: food.id, transferAccountId: null })).toMatchObject({
      splits: [],
      categoryId: food.id,
    });
    expect(await list(`accountId=${seeded.cash}`)).toHaveProperty('items', []);
  });

  it('move the other side of a transfer, but not of one that isn’t', async () => {
    const move = await create({ transferAccountId: seeded.cash });
    await change(move.id, { date: '2026-12-11' });
    expect(await list(`accountId=${seeded.cash}`)).toMatchObject({
      items: [{ date: '2026-12-11', amount: 300 }],
    });
    await change(move.id, { amount: -500 });
    expect(await list(`accountId=${seeded.cash}`)).toMatchObject({
      items: [{ date: '2026-12-11', amount: 500 }],
    });
    await change(move.id, { categoryId: 'transfer' });
    expect(await list(`accountId=${seeded.cash}`)).toHaveProperty('items.length', 1);
    const shop = await create();
    expect(
      await testApp.call.status('PATCH', `/transactions/${shop.id}`, { categoryId: 'transfer' }),
    ).toBe(400);
  });

  it('add and take away tags on many at once', async () => {
    const shop = await create({ tags: ['old', 'kept'] });
    const edit = (changes: Record<string, unknown>) =>
      testApp.call.body('POST', '/transactions/bulk', { ids: [shop.id], ...changes });
    const tags = async () => {
      const saved = await testApp.repository.transactions.getTransaction(shop.id);
      return saved.tags;
    };
    await edit({ addTags: ['new'] });
    expect(await tags()).toEqual(['old', 'kept', 'new']);
    await edit({ removeTags: ['old'] });
    expect(await tags()).toEqual(['kept', 'new']);
    await edit({ payee: 'Shops' });
    expect(await tags()).toEqual(['kept', 'new']);
  });
});
