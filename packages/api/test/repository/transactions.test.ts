import { describe, expect, it } from 'vitest';
import { add, category, seeded, spend, testApp } from '#test/support/review-fixes-fixtures.ts';

const list = async (query: string) => await testApp.call.body('GET', `/transactions?${query}`);

describe('notes and tags', () => {
  it('saves a note and tags, finds transactions by tag, and lists the tags in use', async () => {
    const lunch = await testApp.call.body('POST', '/transactions', {
      accountId: seeded.current,
      date: '2026-12-10',
      amount: -1200,
      payee: 'Cafe',
      note: 'With Sam',
      tags: ['Work', 'lunch'],
    });
    expect(lunch).toMatchObject({ note: 'With Sam', tags: ['work', 'lunch'] });
    const train = await spend({ accountId: seeded.current, amount: -3000 });
    expect(train).toMatchObject({ note: '', tags: [] });
    const patched = await testApp.call.body('PATCH', `/transactions/${train.id}`, {
      note: 'Client visit',
      tags: ['#Work', 'travel', 'work'],
    });
    expect(patched).toMatchObject({ note: 'Client visit', tags: ['work', 'travel'] });

    const tagged = async (tag: string) => {
      const { items } = await testApp.call.body(
        'GET',
        `/transactions?tag=${encodeURIComponent(tag)}`,
      );
      return items.map((tx) => tx.payee);
    };
    expect(await tagged('WORK')).toEqual(['Supermarket', 'Cafe']);
    expect(await tagged('travel')).toEqual(['Supermarket']);
    expect(await tagged('nothing')).toEqual([]);
    expect(await testApp.call.body('GET', '/tags')).toEqual([
      { tag: 'lunch', count: 1 },
      { tag: 'travel', count: 1 },
      { tag: 'work', count: 2 },
    ]);
    expect(await testApp.call.status('PATCH', `/transactions/${train.id}`, { tags: [''] })).toBe(
      400,
    );
  });
});

const payees = async (query: string) => {
  const { items } = await list(query);
  return items.map((tx) => tx.payee);
};

const threePayees = async () => {
  const food = await category('Food');
  const bills = await category('Bills');
  await add({
    accountId: seeded.current,
    date: '2026-12-01',
    amount: -500,
    payee: 'banana',
    extra: { categoryId: food.id },
  });
  await add({
    accountId: seeded.cash,
    date: '2026-12-02',
    amount: -9000,
    payee: 'Apple',
    extra: { categoryId: bills.id },
  });
  await add({ accountId: seeded.current, date: '2026-12-03', amount: 2000, payee: 'cherry' });
};

describe('sorting and running balances', () => {
  it('gives each transaction its account’s balance once it is counted', async () => {
    await add({ accountId: seeded.current, date: '2026-12-01', amount: 100_000, payee: 'Salary' });
    await add({ accountId: seeded.current, date: '2026-12-03', amount: -2500, payee: 'Cafe' });
    await add({ accountId: seeded.cash, date: '2026-12-02', amount: 5000, payee: 'Found' });
    await add({ accountId: seeded.current, date: '2026-12-02', amount: -10_000, payee: 'Rent' });
    const page = await list(`accountId=${seeded.current}`);
    expect(page.items.map((tx) => [tx.payee, tx.balance])).toEqual([
      ['Cafe', 87_500],
      ['Rent', 90_000],
      ['Salary', 100_000],
    ]);
    expect(await list('tag=none')).toHaveProperty('items', []);
    expect(await list(`accountId=${seeded.current}&month=2026-12&limit=1`)).toHaveProperty(
      'items[0].balance',
      87_500,
    );
  });

  it('sorts by any column, both ways, a page at a time', async () => {
    await threePayees();
    expect(await payees('sort=date&order=asc')).toEqual(['banana', 'Apple', 'cherry']);
    expect(await payees('sort=date')).toEqual(['cherry', 'Apple', 'banana']);
    expect(await payees('sort=payee&order=asc')).toEqual(['Apple', 'banana', 'cherry']);
    expect(await payees('sort=payee&order=desc')).toEqual(['cherry', 'banana', 'Apple']);
    expect(await payees('sort=amount&order=asc')).toEqual(['Apple', 'banana', 'cherry']);
    expect(await payees('sort=category&order=asc')).toEqual(['Apple', 'banana', 'cherry']);
    expect(await payees('sort=category&order=desc')).toEqual(['banana', 'Apple', 'cherry']);
    expect(await payees('sort=account&order=asc')).toEqual(['Apple', 'cherry', 'banana']);
  });

  it.each(['memo', 'note'])('sorts by %s, with those that have none last', async (column) => {
    for (const [payee, text] of [
      ['blank', ''],
      ['second', 'Beta'],
      ['first', 'alpha'],
    ] as const) {
      await add({
        accountId: seeded.current,
        date: '2026-12-01',
        amount: -1,
        payee,
        extra: { [column]: text },
      });
    }
    expect(await payees(`sort=${column}&order=asc`)).toEqual(['first', 'second', 'blank']);
    expect(await payees(`sort=${column}&order=desc`)).toEqual(['second', 'first', 'blank']);
  });

  it('goes on from where a sorted page ended', async () => {
    await threePayees();
    const first = await list('sort=payee&order=asc&limit=2');
    expect(first.items.map((tx) => tx.payee)).toEqual(['Apple', 'banana']);
    const second = await list(`sort=payee&order=asc&limit=2&cursor=${String(first.nextCursor)}`);
    expect(second).toMatchObject({
      items: [expect.objectContaining({ payee: 'cherry' })],
      nextCursor: null,
    });

    const newest = await list('limit=1');
    expect(
      await testApp.call.status(
        'GET',
        `/transactions?sort=payee&cursor=${String(newest.nextCursor)}`,
      ),
    ).toBe(400);
    expect(
      await testApp.call.status('GET', `/transactions?cursor=${String(first.nextCursor)}`),
    ).toBe(400);
    expect(await testApp.call.status('GET', '/transactions?sort=colour')).toBe(400);
  });
});
