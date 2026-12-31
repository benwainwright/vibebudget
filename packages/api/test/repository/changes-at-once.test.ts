import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'bun:test';
import { accounts as accountsTable } from '#src/db/schema.ts';
import { BadRequestError } from '#src/errors.ts';
import { databaseOf } from '#test/support/repository.ts';
import { category, inAccount, seeded, split, spend, testApp } from '#test/support/review-fixes-fixtures.ts';

const MONTH = '2026-12';
const TODAY = '2026-12-14';

describe('two changes made at the same time', () => {
  it('both count when they move money from the same category', async () => {
    const { assignments } = testApp.repository;
    const [food, fun, bills] = [await category('Food'), await category('Fun'), await category('Bills')];
    await assignments.assign({ month: MONTH, categoryId: food.id, amount: 9000 });
    await Promise.all([
      assignments.moveMoney({ month: MONTH, fromCategoryId: food.id, toCategoryId: fun.id, amount: 3000 }),
      assignments.moveMoney({ month: MONTH, fromCategoryId: food.id, toCategoryId: bills.id, amount: 6000 }),
    ]);
    const saved = await assignments.listAssignments();
    expect(new Map(saved.map(({ categoryId, amount }) => [categoryId, amount]))).toEqual(
      new Map([
        [fun.id, 3000],
        [bills.id, 6000],
      ]),
    );
  });

  it('both count when they choose different notifications', async () => {
    const { settings } = testApp.repository;
    const off = { notify: false, badge: false };
    await settings.setNotificationChoice('bills', { notify: true, badge: true });
    await Promise.all([settings.setNotificationChoice('bills', off), settings.setNotificationChoice('prices', off)]);
    expect(await settings.getNotificationSettings()).toMatchObject({ bills: off, prices: off });
  });

  it('both count when they say which payees aren’t the same', async () => {
    const { payees, settings } = testApp.repository;
    await Promise.all([payees.markNotSame({ payees: ['A', 'B'] }), payees.markNotSame({ payees: ['C', 'D'] })]);
    expect(await settings.getSetting('payees-not-same')).toHaveLength(2);
  });

  it('match an account to the bank only once', async () => {
    const { accounts } = testApp.repository;
    await databaseOf(testApp.repository).update(accountsTable).set({ bankBalance: 5000 }).where(eq(accountsTable.id, seeded.current));
    await Promise.all([accounts.reconcileAccount(seeded.current, TODAY), accounts.reconcileAccount(seeded.current, TODAY)]);
    expect(await accounts.getAccount(seeded.current)).toHaveProperty('balance', 5000);
  });

  it('both count when they change where an account started', async () => {
    const { accounts, statements } = testApp.repository;
    const adjustment = { accountId: seeded.current, by: 100, today: TODAY };
    await Promise.all([statements.adjustStartingBalance(adjustment), statements.adjustStartingBalance(adjustment)]);
    expect(await accounts.getAccount(seeded.current)).toHaveProperty('balance', 200);
  });
});

describe('a change inside a larger one', () => {
  it('is taken back alone when only it is refused', async () => {
    const [food, fun] = [await category('Food'), await category('Fun')];
    const { id } = await spend({ accountId: seeded.current, amount: -1000 });
    await split(id, [
      { categoryId: food.id, amount: -400 },
      { categoryId: fun.id, amount: -600 },
    ]);
    await testApp.repository.runAtOnce(async ({ transactionEdits, assignments }) => {
      await assignments.assign({ month: MONTH, categoryId: food.id, amount: 100 });
      const change = transactionEdits.updateTransaction(id, { categoryId: food.id, transferAccountId: seeded.current });
      await expect(change).rejects.toBeInstanceOf(BadRequestError);
    });
    expect(await testApp.repository.assignments.getAssigned(MONTH, food.id)).toBe(100);
    expect(await inAccount(seeded.current)).toMatchObject([{ id, splits: [{ categoryId: food.id }, { categoryId: fun.id }] }]);
  });

  it('goes with the larger one when that’s refused', async () => {
    const food = await category('Food');
    const refused = testApp.repository.runAtOnce(async ({ assignments, categories }) => {
      await assignments.addToAssigned([{ month: MONTH, categoryId: food.id, amount: 100 }]);
      await categories.requireCategory('missing', false);
    });
    await expect(refused).rejects.toThrow();
    expect(await testApp.repository.assignments.listAssignments()).toEqual([]);
  });
});
