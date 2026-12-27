import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { category, inAccount, seeded, testApp } from '#test/support/review-fixes-fixtures.ts';

const waiting = (importId: string) => ({
  importId,
  date: '2026-12-13',
  amount: -500,
  payee: 'Card shop',
  memo: '',
  categoryId: null,
  transferAccountId: null,
});

const pending = async () => {
  const pending = await testApp.repository.pending.listPending(seeded.current);
  return Object.fromEntries(pending.map((payment) => [payment.importId, payment]));
};

describe('what still points at something deleted', () => {
  it('moves a pending payment’s category with the rest, or leaves it to be chosen again', async () => {
    const [food, fun] = [await category('Food'), await category('Fun')];
    await testApp.repository.pending.replacePending(seeded.current, [
      waiting('chosen'),
      waiting('other'),
    ]);
    await testApp.repository.pending.categorisePending({
      accountId: seeded.current,
      importId: 'chosen',
      choice: { categoryId: food.id, transferAccountId: null },
    });

    await testApp.call('DELETE', `/categories/${food.id}?moveTo=${fun.id}`);
    expect(await pending()).toMatchObject({ chosen: { categoryId: fun.id, chosen: true } });

    await testApp.call('DELETE', `/categories/${fun.id}`);
    expect(await pending()).toMatchObject({ chosen: { categoryId: null, chosen: false } });
    await testApp.repository.imports.settlePending(seeded.current, 'chosen');
    const [first] = await inAccount(seeded.current);
    expect(first).toMatchObject({ amount: -500, categoryId: null });
  });

  it('forgets that a pending payment was a transfer to an account that’s gone', async () => {
    await testApp.repository.pending.replacePending(seeded.current, [
      waiting('cashpoint'),
      waiting('kept'),
    ]);
    await testApp.repository.pending.categorisePending({
      accountId: seeded.current,
      importId: 'cashpoint',
      choice: { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash },
    });
    await testApp.repository.pending.categorisePending({
      accountId: seeded.current,
      importId: 'kept',
      choice: { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.savings },
    });
    await testApp.call('DELETE', `/accounts/${seeded.cash}`);
    expect(await pending()).toMatchObject({
      cashpoint: { categoryId: null, transferAccountId: null, chosen: false },
      kept: { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.savings, chosen: true },
    });
  });

  it('doesn’t carry over a choice left behind by something deleted before it was cleared up', async () => {
    const food = await category('Food');
    await testApp.repository.pending.replacePending(seeded.current, [
      waiting('kept'),
      waiting('gone'),
      waiting('nowhere'),
    ]);
    await testApp.repository.pending.categorisePending({
      accountId: seeded.current,
      importId: 'kept',
      choice: { categoryId: food.id, transferAccountId: null },
    });
    await testApp.repository.pending.categorisePending({
      accountId: seeded.current,
      importId: 'gone',
      choice: { categoryId: food.id, transferAccountId: null },
    });
    await testApp.database.db.execute(
      sql`update pending_transactions set category_id = 'deleted' where import_id = 'gone'`,
    );
    await testApp.repository.pending.categorisePending({
      accountId: seeded.current,
      importId: 'nowhere',
      choice: { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: null },
    });
    const choices = await testApp.repository.pending.pendingChoices(seeded.current);
    expect([...choices].map(([importId]) => importId)).toEqual(['kept']);
  });
});
