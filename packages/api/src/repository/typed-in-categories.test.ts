import { textContaining } from '../test/matchers.ts';
import { describe, it, expect } from 'vitest';
import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { testApp, seeded, typeIn, bankSends, inAccount } from '../test/hand-entered-fixtures.ts';

describe('one typed in without a category', () => {
  it('takes the one rules gave the bank’s, arriving after it or before', async () => {
    const { body: later } = await typeIn({ categoryId: null });
    await bankSends('b1', { categoryId: seeded.fun });
    const inAccountResult = await inAccount();
    expect(inAccountResult.find((tx) => tx.id === later.id)).toMatchObject({ categoryId: seeded.fun, categoryByHand: false });

    await bankSends('b2', { payee: 'Boots', amount: -700, categoryId: seeded.fun, categoryByHand: true });
    const { body: before } = await typeIn({ categoryId: null, payee: 'Chemist', amount: -650, date: '2026-12-13' });
    const updatedInAccountResult = await inAccount();
    const bank = updatedInAccountResult.find((tx) => tx.payee === 'Boots');
    const paired = await testApp.call('POST', `/transactions/${before.id}/pair`, { bankTransactionId: bank!.id });
    expect(paired).toMatchObject({ status: 200, body: { categoryId: seeded.fun, categoryByHand: true, payee: 'Chemist' } });
  });

  it('stays without one when the bank’s has none, or is a transfer', async () => {
    const { body: typed } = await typeIn({ categoryId: null });
    await bankSends('b1', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cashAccount });
    const { body: other } = await typeIn({ categoryId: null, payee: 'Costa', amount: -300 });
    await bankSends('b2', { payee: 'COSTA', amount: -300 });
    for (const { id } of [typed, other]) {
      const inAccountResult = await inAccount();
      expect(inAccountResult.find((tx) => tx.id === id)).toMatchObject({ categoryId: null, transferAccountId: null });
    }
  });
});

describe('one still waiting for the bank’s', () => {
  it('can’t be a transfer, whole or in part, as it isn’t on the books yet', async () => {
    const {
      body: { id },
    } = await typeIn({});
    const refused = { status: 400, body: { error: textContaining('waiting for the bank') } };
    expect(await testApp.call('PATCH', `/transactions/${id}`, { transferAccountId: seeded.cashAccount })).toMatchObject(refused);
    expect(
      await testApp.call('PUT', `/transactions/${id}/splits`, {
        splits: [
          { categoryId: seeded.food, amount: -1000 },
          { categoryId: TRANSFER_CATEGORY_ID, amount: -250, transferAccountId: seeded.cashAccount },
        ],
      }),
    ).toMatchObject(refused);
    expect(await testApp.call.body('GET', `/transactions?accountId=${seeded.cashAccount}`)).toHaveProperty('items', []);
  });
});
