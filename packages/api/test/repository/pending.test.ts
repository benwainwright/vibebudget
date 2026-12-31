import { describe, expect, it } from 'bun:test';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { monzoApp } from '#test/support/pots-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';

const COFFEE_RULE = queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'coffee' }]);

const cart = async () => {
  const { items } = await monzoApp.call.body('GET', '/transactions');
  const found = items.filter((tx) => tx.payee === 'Coffee Cart');
  expect(found).toHaveLength(1);
  return found[0]!;
};

const settleAtMonzo = async (accountId: string) => {
  await monzoApp.monzoMock.request('/mock/settle', { method: 'POST' });
  await monzoApp.call('POST', `/accounts/${accountId}/sync`);
};

const pendingCoffee = async () => {
  const accountId = await linkMonzo(monzoApp);
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Everyday' });
  const coffee = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Coffee' });
  const treats = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Treats' });
  const payment = await cart();
  const choose = (body: Record<string, unknown>) => monzoApp.call('PATCH', `/transactions/${payment.id}`, body);
  return { accountId, coffee, treats, payment, choose };
};

const account = async (accountId: string) => {
  const accounts = await monzoApp.call.body('GET', '/accounts');
  return accounts.find((item) => item.id === accountId)!;
};

describe('a payment Monzo still has pending', () => {
  it('is in the ledger, marked pending, with the balance matching the bank’s', async () => {
    const { accountId, payment } = await pendingCoffee();
    expect(payment).toMatchObject({ amount: -350, pending: true, source: 'bank', categoryId: null });
    const before = await account(accountId);
    expect(before.bankBalance).toBe(before.balance);
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await cart()).toEqual(payment);
    expect(await account(accountId)).toMatchObject({ balance: before.balance, bankBalance: before.balance });
  });

  it('is spent from its category straight away', async () => {
    const { coffee, choose } = await pendingCoffee();
    await choose({ categoryId: coffee.id });
    const budget = await monzoApp.call.body('GET', '/budget/2026-12');
    const lines = budget.groups.flatMap((group) => group.categories);
    expect(lines.find((line) => line.id === coffee.id)).toMatchObject({ activity: -350, available: -350 });
  });

  it('keeps the category you chose when it settles, and loses the mark', async () => {
    const { accountId, coffee, choose, payment } = await pendingCoffee();
    await choose({ categoryId: coffee.id });
    await settleAtMonzo(accountId);
    const settled = await cart();
    expect(settled).toMatchObject({ id: payment.id, amount: -350, categoryId: coffee.id });
    expect(settled).not.toHaveProperty('pending');
    const { balance, bankBalance } = await account(accountId);
    expect(bankBalance).toBe(balance);
  });

  it('is categorised by a new rule, unless you chose for it', async () => {
    const { coffee, treats, choose } = await pendingCoffee();
    await monzoApp.call('POST', '/rules', { name: 'Coffee', query: COFFEE_RULE, categoryId: coffee.id });
    await monzoApp.call('POST', '/rules/apply');
    expect(await cart()).toMatchObject({ categoryId: coffee.id, pending: true });
    await choose({ categoryId: treats.id });
    await monzoApp.call('POST', '/rules/apply');
    expect(await cart()).toMatchObject({ categoryId: treats.id, pending: true });
  });

  it('can be made a transfer before it settles', async () => {
    const { accountId, choose } = await pendingCoffee();
    const cash = await monzoApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash', balance: 0 });
    await choose({ categoryId: 'transfer', transferAccountId: cash.id });
    await settleAtMonzo(accountId);
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${cash.id}`);
    expect(items).toEqual<unknown>([expect.objectContaining({ amount: 350, categoryId: 'transfer', transferAccountId: accountId })]);
  });
});
