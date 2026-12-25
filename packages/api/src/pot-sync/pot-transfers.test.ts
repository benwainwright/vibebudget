import { describe, it, expect } from 'vitest';
import { linkMonzo } from '../test/link-monzo.ts';
import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { monzoApp, balances, potBalances } from '../test/pots-fixtures.ts';

describe('pots', () => {
  it('shows money moved in and out of a pot as a transfer, in the account and in the pot', async () => {
    const accountId = await linkMonzo(monzoApp);
    await monzoApp.bank.movePot({ accountId, potId: 'pot_mock_holiday', amount: -2500, dedupeId: 'out' });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    const accounts = await monzoApp.call.body('GET', '/accounts');
    const holiday = accounts.find((account) => account.name === 'Holiday');
    const { items: moves } = await monzoApp.call.body('GET', `/transactions?accountId=${holiday!.id}`);
    expect(moves.map((move) => [move.amount, move.categoryId, move.transferAccountId])).toEqual([
      [-2500, TRANSFER_CATEGORY_ID, accountId],
      [10_000, TRANSFER_CATEGORY_ID, accountId],
    ]);
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
    const main = items.filter((item) => item.originalPayee === 'Holiday');
    expect(main.map((move) => [move.amount, move.transferAccountId])).toEqual([
      [2500, holiday!.id],
      [-10_000, holiday!.id],
    ]);
    expect(await balances()).toEqual({ main: 123_290, Holiday: 7500, Bills: 0, Later: 0 });
    const updatedAccounts = await monzoApp.call.body('GET', '/accounts');
    expect(updatedAccounts.find((account) => account.id === holiday!.id)).toMatchObject({
      balance: 7500,
      bankBalance: 7500,
    });
  });

  it('takes a bill paid from a pot out of the account, after moving the money there from the pot', async () => {
    const accountId = await linkMonzo(monzoApp);
    const bill = (name: string, isMoveListed = false) =>
      monzoApp.monzoMock.request('/mock/transactions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amount: '-15.00', name, potId: 'pot_mock_bills', listMove: isMoveListed }),
      });
    await bill('Water Co');
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 2);
    const { items: fromPot } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}&potId=pot_mock_bills`);
    expect(fromPot.map((item) => [item.payee, item.amount, item.categoryId])).toEqual(
      expect.arrayContaining([
        ['Water Co', -1500, null],
        ['Transfer', 1500, TRANSFER_CATEGORY_ID],
      ]),
    );
    expect(fromPot).toHaveLength(2);
    expect(await monzoApp.call.body('GET', `/transactions?potId=pot_mock_holiday`)).toHaveProperty('items.length', 1);
    expect(await balances()).toEqual({ main: 120_790, Holiday: 10_000, Bills: -1500, Later: 0 });

    await bill('Gas Co', true);
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 2);
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 0);
    expect(await balances()).toEqual({ main: 120_790, Holiday: 10_000, Bills: -3000, Later: 0 });
    expect(await potBalances()).toMatchObject({ Bills: -3000 });
  });
});
