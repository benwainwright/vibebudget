import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import {
  category,
  inAccount,
  seeded,
  spend,
  split,
  testApp,
} from '#test/support/review-fixes-fixtures.ts';

describe('transfers that can’t be made', () => {
  it('leaves the transaction as it was', async () => {
    const food = await category('Food');
    const { id } = await spend({ accountId: seeded.current, amount: -5000 });
    await split(id, [
      { categoryId: food.id, amount: -3000 },
      { categoryId: food.id, amount: -2000 },
    ]);
    const [before] = await inAccount(seeded.current);
    for (const transferAccountId of [seeded.current, 'missing']) {
      const change = { categoryId: TRANSFER_CATEGORY_ID, transferAccountId };
      expect(
        await testApp.call.status('PATCH', `/transactions/${id}`, change),
      ).toBeGreaterThanOrEqual(400);
      expect(await inAccount(seeded.current)).toEqual([before]);
    }
    const other = await spend({ accountId: seeded.savings, amount: -700 });
    const bulk = await testApp.call('POST', '/transactions/bulk', {
      ids: [id, other.id],
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.current,
    });
    expect(bulk.body).toMatchObject({ changed: 1, skipped: [{ id }] });
    const inAccountResult = await inAccount(seeded.current);
    expect(inAccountResult.find((tx) => tx.id === id)).toMatchObject({
      categoryId: SPLIT_CATEGORY_ID,
    });
  });

  it('doesn’t leave half of a new one behind', async () => {
    const made = await testApp.call('POST', '/transactions', {
      accountId: seeded.cash,
      date: '2026-12-10',
      amount: -500,
      payee: 'Oops',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.cash,
    });
    expect(made.status).toBe(400);
    expect(await inAccount(seeded.cash)).toEqual([]);
  });
});

describe('both sides of a transfer', () => {
  it('stay a pair when applying rules matches the other side to a category', async () => {
    const food = await category('Food');
    const rule = (query: string, extra: Record<string, unknown>) =>
      testApp.call('POST', '/rules', {
        name: query,
        enabled: true,
        query,
        categoryId: null,
        transferAccountId: null,
        payee: null,
        memo: null,
        ...extra,
      });
    const out = await spend({
      accountId: seeded.current,
      amount: -4000,
      extra: { payee: 'ATM', date: '2026-12-11' },
    });
    const back = await spend({ accountId: seeded.cash, amount: 4000, extra: { payee: 'Paid in' } });
    await rule('payee = ATM', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash });
    await rule('payee = "Paid in"', { categoryId: food.id });
    await testApp.call('POST', '/rules/apply');
    expect(await inAccount(seeded.current)).toEqual([
      expect.objectContaining({ id: out.id, transferAccountId: seeded.cash }),
    ]);
    expect(await inAccount(seeded.cash)).toEqual([
      expect.objectContaining({
        id: back.id,
        categoryId: TRANSFER_CATEGORY_ID,
        transferAccountId: seeded.current,
      }),
    ]);
  });

  it('follow each other’s amount, whichever is changed', async () => {
    const { id } = await spend({
      accountId: seeded.current,
      amount: -4000,
      extra: { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash },
    });
    const [side] = await inAccount(seeded.cash);
    await testApp.call('PATCH', `/transactions/${side!.id}`, { amount: 4500, date: '2026-12-12' });
    expect(await inAccount(seeded.current)).toEqual([
      expect.objectContaining({ id, amount: -4500, date: '2026-12-12' }),
    ]);
  });
});

describe('a rule that makes transfers, applied to what has a category', () => {
  it('leaves alone what’s already in the account it moves money to', async () => {
    const food = await category('Food');
    const rule = await testApp.call.body('POST', '/rules', {
      name: 'Cash',
      query: 'payee ~ "cashpoint"',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.cash,
    });
    await testApp.repository.imports.importNew(seeded.cash, [
      {
        importId: 'a',
        date: '2026-12-10',
        amount: 900,
        payee: 'Cashpoint',
        memo: '',
        categoryId: food.id,
      },
    ]);
    await testApp.repository.imports.importNew(seeded.current, [
      {
        importId: 'b',
        date: '2026-12-01',
        amount: -2000,
        payee: 'Cashpoint',
        memo: '',
        categoryId: food.id,
      },
    ]);
    const applied = await testApp.call('POST', `/rules/${rule.id}/recategorise`);
    expect(applied).toMatchObject({ status: 200, body: { recategorised: 1 } });
    expect(await inAccount(seeded.cash)).toEqual([
      expect.objectContaining({ amount: 900, categoryId: food.id }),
      expect.objectContaining({ amount: 2000, transferAccountId: seeded.current }),
    ]);
  });
});
