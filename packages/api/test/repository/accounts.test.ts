import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { add, category, seeded, split, testApp } from '#test/support/review-fixes-fixtures.ts';

const linkedAs = async (status: 'linked' | 'expired' | 'pending') => {
  const { bankLinks, accounts } = testApp.repository;
  await bankLinks.createBankLink({
    id: status,
    externalId: status,
    status,
    historyDays: 90,
    accessExpiresAt: '2027-03-14T12:00:00.000Z',
  });
  const id = await bankLinks.createLinkedAccount({
    name: status,
    currency: 'GBP',
    bankLinkId: status,
    externalId: status,
  });
  return accounts.getAccount(id);
};

describe('accounts', () => {
  it('say how their bank link is, if they have one', async () => {
    expect(await testApp.repository.accounts.getAccount(seeded.current)).toHaveProperty(
      'bank',
      null,
    );
    const bank = { lastSyncedAt: null, accessExpiresAt: '2027-03-14T12:00:00.000Z' };
    expect(await linkedAs('linked')).toHaveProperty('bank', { ...bank, status: 'linked' });
    expect(await linkedAs('expired')).toHaveProperty('bank', { ...bank, status: 'expired' });
  });

  it('can’t be changed when there’s no such account', async () => {
    expect(await testApp.call.status('PATCH', '/accounts/missing', { name: 'Nope' })).toBe(404);
    expect(await testApp.call.status('PATCH', '/accounts/missing', { onBudget: true })).toBe(404);
  });

  it('add up each day’s changes to open budget accounts', async () => {
    const { id: closed } = await testApp.call.body('POST', '/accounts', {
      name: 'Old',
      type: 'current',
      startingBalance: 0,
    });
    const payment = { amount: -100, payee: 'Shop' };
    await add({ ...payment, accountId: closed, date: '2026-12-02' });
    await testApp.call('PATCH', `/accounts/${closed}`, { closed: true });
    await add({ ...payment, accountId: seeded.current, date: '2026-11-30' });
    await add({ ...payment, accountId: seeded.savings, date: '2026-12-02' });
    await add({ ...payment, accountId: seeded.current, date: '2026-12-03' });
    await add({ ...payment, accountId: seeded.cash, date: '2026-12-03' });
    await add({ ...payment, accountId: seeded.current, date: '2026-12-01' });
    expect(await testApp.repository.accounts.budgetChangesSince('2026-12-01')).toEqual([
      { date: '2026-12-01', amount: -100 },
      { date: '2026-12-03', amount: -200 },
    ]);
  });

  it('leave transfers to them without a category, for rules to fill in, when deleted', async () => {
    await add({
      accountId: seeded.current,
      date: '2026-12-01',
      amount: -100,
      payee: 'Move',
      extra: { transferAccountId: seeded.cash },
    });
    await testApp.call('DELETE', `/accounts/${seeded.cash}`);
    expect(await testApp.call.body('GET', '/transactions')).toMatchObject({
      items: [{ categoryId: null, categoryByHand: false, transferAccountId: null }],
    });
  });
});

describe('the budget’s own records', () => {
  it('begin with the first month money was assigned in, or this one', async () => {
    const { assignments } = testApp.repository;
    const food = await category('Food');
    expect(await assignments.budgetStart('2026-12-14')).toBe('2026-12');
    await assignments.assign({ month: '2027-02', categoryId: food.id, amount: 100 });
    expect(await assignments.budgetStart('2026-12-14')).toBe('2026-12');
    await assignments.assign({ month: '2026-10', categoryId: food.id, amount: 100 });
    expect(await assignments.budgetStart('2026-12-14')).toBe('2026-10');
  });

  it('count money from before it began as income, only when there is some', async () => {
    const { budget } = testApp.repository;
    expect(await budget.budgetInput('2026-12-14')).toHaveProperty('transactions', []);
    await add({ accountId: seeded.current, date: '2026-11-01', amount: 500, payee: 'Gift' });
    await add({ accountId: seeded.current, date: '2026-10-01', amount: 200, payee: 'Gift' });
    expect(await budget.budgetInput('2026-12-14')).toHaveProperty('transactions', [
      { date: '2026-12-01', categoryId: INCOME_CATEGORY_ID, amount: 700, count: 1 },
    ]);
  });

  it('keep snoozed targets and money moved away only while there are some', async () => {
    const { targets } = testApp.repository;
    const food = await category('Food');
    const where = { month: '2026-12' as const, categoryId: food.id };
    await targets.snoozeTarget({ ...where, snoozed: true });
    expect(await targets.listSnoozes()).toEqual([where]);
    await targets.snoozeTarget({ ...where, snoozed: false });
    expect(await targets.listSnoozes()).toEqual([]);

    await targets.setGivenUp({ ...where, amount: 300 });
    await targets.giveBackAdded({ ...where, amount: 100 });
    expect(await targets.listGivenUp()).toEqual([{ ...where, amount: 200 }]);
    await targets.giveBackAdded({ ...where, amount: 500 });
    expect(await targets.listGivenUp()).toEqual([]);
    await targets.setGivenUp({ ...where, amount: 0 });
    expect(await targets.listGivenUp()).toEqual([]);
  });

  it.each(['income', 'transfer'])(
    'refuse to budget for “%s”, which isn’t a category of yours',
    async (id) => {
      const base = '/budget/2026-12/categories';
      expect(await testApp.call.status('PUT', `${base}/${id}`, { amount: 100 })).toBe(400);
      expect(await testApp.call.status('PUT', `${base}/${id}/target`, { amount: 100 })).toBe(400);
      expect(await testApp.call.status('DELETE', `${base}/${id}/target`)).toBe(400);
      expect(
        await testApp.call.status('PUT', `${base}/${id}/target/snooze`, { snoozed: true }),
      ).toBe(400);
      expect(await testApp.call.status('GET', `${base}/${id}/activity`)).toBe(400);
      expect(await testApp.call.status('DELETE', `/categories/${id}`)).toBe(404);
      const food = await category('Food');
      expect(await testApp.call.status('DELETE', `/categories/${food.id}?moveTo=${id}`)).toBe(400);
      await expect(
        testApp.repository.targets.setGivenUp({ month: '2026-12', categoryId: id, amount: 1 }),
      ).rejects.toThrow('cannot be assigned');
    },
  );
});

describe('deleting a category group', () => {
  it('won’t move its money to a category inside it', async () => {
    const food = await category('Food');
    const { id: other } = await testApp.call.body('POST', '/categories', {
      groupId: food.groupId,
      name: 'Eating out',
    });
    expect(await testApp.call.error('DELETE', `/groups/${food.groupId}?moveTo=${other}`)).toContain(
      'outside the group',
    );
    expect(await testApp.call.body('GET', '/categories')).toHaveProperty('categories.length', 2);
  });
});

describe('the spending behind a report', () => {
  it('lists the newest first, then the most spent', async () => {
    const food = await category('Food');
    const bills = await category('Bills');
    const spent = (date: string, amount: number) =>
      add({
        accountId: seeded.current,
        date,
        amount,
        payee: String(amount),
        extra: { categoryId: food.id },
      });
    await spent('2026-12-01', -900);
    await spent('2026-12-02', -100);
    await spent('2026-12-02', -300);
    await spent('2026-12-02', -200);
    await add({ accountId: seeded.current, date: '2026-12-02', amount: -250, payee: 'Shop' });
    const { items } = await testApp.call.body('GET', '/transactions');
    const shop = items.find(({ payee }) => payee === 'Shop');
    await split(shop!.id, [
      { categoryId: food.id, amount: -150 },
      { categoryId: bills.id, amount: -100 },
    ]);
    const request = {
      from: '2026-12-01',
      to: '2026-12-31',
      kind: 'spending' as const,
      categories: [food.id],
    };
    const rows = await testApp.repository.reports.reportActivity(request);
    expect(rows.map(({ amount }) => amount)).toEqual([300, 200, 150, 100, 900]);
  });
});
