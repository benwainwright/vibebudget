import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, hasText } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';
import { errorIn } from '#test/support/call-api.ts';

const searchable = async () => {
  const { rent, power, account } = await seedBudget();
  const spend = async ({
    payee,
    amount,
    categoryId,
  }: {
    payee: string;
    amount: number;
    categoryId: string | null;
  }) =>
    await testApp.call.body('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-05',
      amount,
      payee,
      categoryId,
    });
  await spend({ payee: 'Landlord', amount: -90_000, categoryId: rent.id });
  await spend({ payee: 'Power Co', amount: -3000, categoryId: power.id });
  const shop = await spend({ payee: 'Shop', amount: -3000, categoryId: null });
  await testApp.call('PUT', `/transactions/${shop.id}/splits`, {
    splits: [
      { categoryId: rent.id, amount: -1000 },
      { categoryId: power.id, amount: -2000 },
    ],
  });
  await spend({ payee: 'Employer', amount: 200_000, categoryId: INCOME_CATEGORY_ID });
  const search = async (query: string, extra = '') => {
    const { items } = await testApp.call.body(
      'GET',
      `/transactions?q=${encodeURIComponent(query)}${extra}`,
    );
    return items.map((item) => item.payee);
  };
  return { search, account };
};

describe('transactions', () => {
  it('creates, filters, updates and deletes transactions', async () => {
    const { account, rent } = await seedBudget();
    const created = await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-11-02',
      amount: -500,
      payee: 'Shop',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ categoryId: null, source: 'manual', memo: '' });

    expect(
      await testApp.call.body('GET', `/transactions?q=${encodeURIComponent('month = 2026-11')}`),
    ).toHaveProperty('items.length', 1);
    expect(await testApp.call.body('GET', '/transactions?uncategorised=true')).toHaveProperty(
      'items.length',
      1,
    );
    expect(await testApp.call.body('GET', '/transactions?uncategorised=false')).toHaveProperty(
      'items.length',
      2,
    );

    const updated = await testApp.call('PATCH', `/transactions/${created.body.id}`, {
      categoryId: rent.id,
      memo: 'note',
    });
    expect(updated.body).toMatchObject({ categoryId: rent.id, memo: 'note' });
    const transfer = await testApp.call('PATCH', `/transactions/${created.body.id}`, {
      categoryId: TRANSFER_CATEGORY_ID,
    });
    expect(transfer.status).toBe(400);
    expect(errorIn(transfer)).toMatch(/account a transfer goes to/);
    const noAccount = await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-11-03',
      amount: -1,
      categoryId: TRANSFER_CATEGORY_ID,
    });
    expect(noAccount.status).toBe(400);

    expect(await testApp.call.status('DELETE', `/transactions/${created.body.id}`)).toBe(200);
    expect(await testApp.call.status('DELETE', `/transactions/${created.body.id}`)).toBe(404);
    expect(
      await testApp.call.status('PATCH', `/transactions/${created.body.id}`, { memo: 'x' }),
    ).toBe(404);
  });

  it('searches transactions with a query, together with other filters', async () => {
    const { search, account } = await searchable();
    expect(await search('category = power')).toEqual(expect.arrayContaining(['Power Co', 'Shop']));
    expect(await search('category = power')).toHaveLength(2);
    expect(await search('(amount < 50 or payee ~ land) and not category = power')).toEqual([
      'Landlord',
    ]);
    expect(
      await search(
        'category = "Ready to Assign" and account = current and payee != "starting balance"',
      ),
    ).toEqual(['Employer']);
    expect(await search('direction = out', `&accountId=${account.id}&limit=1`)).toHaveLength(1);
    expect(await search('nothing like this')).toEqual([]);
    expect(await search('')).toHaveLength(5);
    expect(await search('direction = out order by amount desc', '&sort=payee&order=asc')).toEqual([
      'Shop',
      'Power Co',
      'Landlord',
    ]);
    expect(await search('order by payee')).toHaveLength(5);
    expect(await search('split = yes and payee = shop')).toEqual(['Shop']);
    const bad = await testApp.call('GET', `/transactions?q=${encodeURIComponent('amount > lots')}`);
    expect(bad.status).toBe(400);
    expect(errorIn(bad)).toBe('Expected an amount for amount, like 12.50');
  });

  it('pages through transactions newest first, with stable cursors', async () => {
    const account = await testApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
    for (const [date, payee] of [
      ['2026-12-01', 'a'],
      ['2026-12-03', 'b'],
      ['2026-12-02', 'c'],
      ['2026-12-03', 'd'],
      ['2026-12-02', 'e'],
    ]) {
      await testApp.call('POST', '/transactions', {
        accountId: account.id,
        date,
        amount: -100,
        payee,
      });
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const after: string = hasText(cursor) ? `&cursor=${cursor}` : '';
      const page: { items: { payee: string }[]; nextCursor: string | null } =
        await testApp.call.body('GET', `/transactions?limit=2${after}`);
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((transaction) => transaction.payee));
      cursor = page.nextCursor;
    } while (hasText(cursor));
    expect(seen).toEqual(['d', 'b', 'e', 'c', 'a']);

    const all = await testApp.call.body('GET', '/transactions');
    expect(all.nextCursor).toBeNull();
    expect(await testApp.call.status('GET', '/transactions?limit=0')).toBe(400);
    expect(await testApp.call.status('GET', '/transactions?limit=x')).toBe(400);
    expect(await testApp.call.error('GET', '/transactions?cursor=junk')).toBe(
      'That page link is no longer valid',
    );
    const notArray = Buffer.from(JSON.stringify({ date: 1 })).toString('base64url');
    expect(await testApp.call.status('GET', `/transactions?cursor=${notArray}`)).toBe(400);
  });

  it('makes transactions uncategorised when their category is deleted', async () => {
    const { account, rent } = await seedBudget();
    const created = await testApp.call.body('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-01',
      amount: -1,
      categoryId: rent.id,
    });
    await testApp.call('DELETE', `/categories/${rent.id}`);
    const { items } = await testApp.call.body('GET', '/transactions?uncategorised=true');
    const [transaction] = items;
    expect(transaction!.id).toBe(created.id);
  });

  it('rejects unknown accounts and categories', async () => {
    const { account } = await seedBudget();
    expect(
      await testApp.call.status('POST', '/transactions', {
        accountId: 'missing',
        date: '2026-12-01',
        amount: 1,
      }),
    ).toBe(404);
    expect(
      await testApp.call.status('POST', '/transactions', {
        accountId: account.id,
        date: '2026-12-01',
        amount: 1,
        categoryId: 'x',
      }),
    ).toBe(404);
  });
});
