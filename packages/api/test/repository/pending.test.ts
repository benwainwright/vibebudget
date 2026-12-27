import { describe, expect, it } from 'vitest';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { monzoApp } from '#test/support/pots-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';

const COFFEE_RULE = queryOf([
  { type: 'text', field: 'payee', operator: 'contains', value: 'coffee' },
]);

const pendingCoffee = async () => {
  const accountId = await linkMonzo(monzoApp);
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Everyday' });
  const coffee = await monzoApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Coffee',
  });
  const [pending] = await monzoApp.call.body('GET', '/pending');
  const path = `/pending/${accountId}/${pending!.importId}`;
  const choose = (body: Record<string, unknown>) => monzoApp.call('PUT', path, body);
  return { choose, coffee, accountId };
};

describe('pots', () => {
  it('doesn’t count a payment twice once it’s in the ledger while the bank still has it pending', async () => {
    const accountId = await linkMonzo(monzoApp);
    const account = async () => {
      const accounts = await monzoApp.call.body('GET', '/accounts');
      return accounts.find((item) => item.id === accountId);
    };
    const before = await account();
    expect(before!.bankBalance).toBe(before!.balance);
    const [pending] = await monzoApp.call.body('GET', '/pending');
    expect(
      await monzoApp.call.status('POST', `/pending/${accountId}/${pending!.importId}/settle`),
    ).toBe(200);
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    const after = await account();
    expect(after!.balance).toBe(before!.balance - 350);
    expect(after!.bankBalance).toBe(after!.balance);
  });

  it('keeps a category chosen for a pending payment, and gives it to the transaction when it settles', async () => {
    const { choose, coffee, accountId } = await pendingCoffee();
    const { body: updatedBody } = await choose({ categoryId: coffee.id, transferAccountId: null });
    expect(updatedBody).toMatchObject({
      categoryId: coffee.id,
      transferAccountId: null,
    });

    expect(await choose({ categoryId: 'split', transferAccountId: null })).toHaveProperty(
      'status',
      400,
    );
    expect(await choose({ categoryId: 'missing', transferAccountId: null })).toHaveProperty(
      'status',
      404,
    );
    expect(await choose({ categoryId: coffee.id, transferAccountId: accountId })).toHaveProperty(
      'status',
      400,
    );
    expect(await choose({ categoryId: 'transfer', transferAccountId: accountId })).toHaveProperty(
      'status',
      400,
    );
    expect(
      await monzoApp.call.status('PUT', `/pending/${accountId}/missing`, {
        categoryId: null,
        transferAccountId: null,
      }),
    ).toBe(404);

    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await monzoApp.call.body('GET', '/pending')).toEqual([
      expect.objectContaining({ categoryId: coffee.id }),
    ]);

    await monzoApp.monzoMock.request('/mock/settle', { method: 'POST' });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await monzoApp.call.body('GET', '/pending')).toEqual([]);
    const { items } = await monzoApp.call.body('GET', '/transactions');
    const settled = items.find((tx) => tx.payee === 'Coffee Cart');
    expect(settled).toMatchObject({ amount: -350, categoryId: coffee.id });
  });

  it('applies a new rule to pending payments, but not to ones you chose', async () => {
    const accountId = await linkMonzo(monzoApp);
    const group = await monzoApp.call.body('POST', '/groups', { name: 'Everyday' });
    const coffee = await monzoApp.call.body('POST', '/categories', {
      groupId: group.id,
      name: 'Coffee',
    });
    const [pending] = await monzoApp.call.body('GET', '/pending');
    expect(pending!.categoryId).toBeNull();
    await monzoApp.call('POST', '/rules/apply');
    expect(await monzoApp.call.body('GET', '/pending')).toHaveProperty('[0].categoryId', null);
    await monzoApp.call('POST', '/rules', {
      name: 'Coffee',
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'coffee' }]),
      categoryId: coffee.id,
    });
    const { categorised } = await monzoApp.call.body('POST', '/rules/apply');
    expect(categorised).toBeGreaterThanOrEqual(1);
    expect(await monzoApp.call.body('GET', '/pending')).toEqual([
      expect.objectContaining({ categoryId: coffee.id, chosen: false }),
    ]);
    await monzoApp.call('PUT', `/pending/${accountId}/${pending!.importId}`, {
      categoryId: null,
      transferAccountId: null,
    });
    await monzoApp.call('POST', '/rules/apply');
    expect(await monzoApp.call.body('GET', '/pending')).toEqual([
      expect.objectContaining({ categoryId: null, chosen: true }),
    ]);
  });

  it('categorises pending payments by rules and scheduled payments, until you choose', async () => {
    const accountId = await linkMonzo(monzoApp);
    const group = await monzoApp.call.body('POST', '/groups', { name: 'Everyday' });
    const coffee = await monzoApp.call.body('POST', '/categories', {
      groupId: group.id,
      name: 'Coffee',
    });
    const treats = await monzoApp.call.body('POST', '/categories', {
      groupId: group.id,
      name: 'Treats',
    });
    await monzoApp.call('POST', '/rules', {
      name: 'Coffee',
      query: COFFEE_RULE,
      categoryId: coffee.id,
    });
    const daily = await monzoApp.call.body('POST', '/recurring', {
      name: 'Daily coffee',
      frequency: 'weekly',
      categoryId: null,
      query: COFFEE_RULE,
      amount: -350,
      anchorDate: '2026-12-01',
    });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    const [pending] = await monzoApp.call.body('GET', '/pending');
    expect(pending).toMatchObject({ categoryId: coffee.id, recurringId: daily.id, chosen: false });

    await monzoApp.call('PUT', `/pending/${accountId}/${pending!.importId}`, {
      categoryId: treats.id,
      transferAccountId: null,
    });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await monzoApp.call.body('GET', '/pending')).toEqual([
      expect.objectContaining({ categoryId: treats.id, chosen: true, recurringId: daily.id }),
    ]);
    await monzoApp.monzoMock.request('/mock/settle', { method: 'POST' });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    const { items } = await monzoApp.call.body('GET', '/transactions');
    const settled = items.find((tx) => tx.payee === 'Coffee Cart');
    expect(settled).toMatchObject({ categoryId: treats.id, recurringId: daily.id });
  });

  it('makes a pending payment a transfer when it settles, unless the category or account went', async () => {
    const accountId = await linkMonzo(monzoApp);
    const cash = await monzoApp.call.body('POST', '/accounts', {
      name: 'Cash',
      type: 'cash',
      balance: 0,
    });
    const group = await monzoApp.call.body('POST', '/groups', { name: 'Everyday' });
    const gone = await monzoApp.call.body('POST', '/categories', {
      groupId: group.id,
      name: 'Gone',
    });
    const [pending] = await monzoApp.call.body('GET', '/pending');
    const path = `/pending/${accountId}/${pending!.importId}`;

    await monzoApp.call('PUT', path, { categoryId: gone.id, transferAccountId: null });
    await monzoApp.call('DELETE', `/categories/${gone.id}`);
    expect([...(await monzoApp.repository.pending.pendingChoices(accountId))]).toEqual([]);

    const other = await monzoApp.call.body('POST', '/accounts', {
      name: 'Other',
      type: 'cash',
      balance: 0,
    });
    await monzoApp.call('PUT', path, { categoryId: 'transfer', transferAccountId: other.id });
    await monzoApp.call('DELETE', `/accounts/${other.id}`);
    expect([...(await monzoApp.repository.pending.pendingChoices(accountId))]).toEqual([]);

    expect(
      await monzoApp.call.status('PUT', path, {
        categoryId: 'transfer',
        transferAccountId: cash.id,
      }),
    ).toBe(200);
    await monzoApp.monzoMock.request('/mock/settle', { method: 'POST' });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${cash.id}`);
    const [side] = items;
    expect(side).toMatchObject({
      amount: 350,
      categoryId: 'transfer',
      transferAccountId: accountId,
    });
  });
});
