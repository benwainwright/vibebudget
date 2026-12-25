import { queryOf } from '../test/query-of.ts';
import { describe, it, vi, expect } from 'vitest';
import type { ImportedTransaction } from './shared.ts';
import { TransfersStore } from './transfers.ts';
import { errorIn } from '../test/call-api.ts';
import { TRANSFER_PAYEE_FIXED, inTextOrder } from '@budget/core';
import { Automation } from '../automation/automation.ts';
import { testApp, seeded, spend, inAccount, patch } from '../test/transfers-fixtures.ts';

describe('a transfer from the bank', () => {
  const move: ImportedTransaction = { importId: 'pot-1', date: '2026-12-12', amount: -20, payee: 'Needs', memo: '' };

  const importing = () => testApp.repository.imports.importTransactions(seeded.current, [{ ...move, transferAccountId: seeded.savings }]);

  it('is saved with its other side, or not at all', async () => {
    const other = vi.spyOn(TransfersStore.prototype, 'otherSide');
    other.mockRejectedValueOnce(new Error('The connection dropped'));
    try {
      await expect(importing()).rejects.toThrow('The connection dropped');
      expect(await inAccount(seeded.current)).toEqual([]);

      expect(await importing()).toBe(1);
      expect(await inAccount(seeded.current)).toMatchObject([{ amount: -20, transferAccountId: seeded.savings }]);
      expect(await inAccount(seeded.savings)).toMatchObject([{ amount: 20, transferAccountId: seeded.current }]);
      expect(await importing()).toBe(0);
      expect(await inAccount(seeded.savings)).toHaveLength(1);
    } finally {
      other.mockRestore();
    }
  });
});

describe('the payee of transfers', () => {
  it('is always “Transfer”, and gives way to its own name when it stops being one', async () => {
    const atm = await spend({ accountId: seeded.current, amount: -2000 });
    const { body: made } = await patch(atm.id, { transferAccountId: seeded.cash });
    expect(made).toMatchObject({ payee: 'Transfer', originalPayee: 'ATM' });

    const refused = await patch(atm.id, { payee: 'Cash machine' });
    expect(refused.status).toBe(400);
    expect(errorIn(refused)).toBe(TRANSFER_PAYEE_FIXED);
    const { body } = await patch(atm.id, { payee: 'Transfer', memo: 'one' });
    expect(body).toMatchObject({ originalPayee: 'ATM', memo: 'one' });
    const { body: updatedBody } = await patch(atm.id, { payee: 'ATM', memo: 'two' });
    expect(updatedBody).toMatchObject({ payee: 'Transfer', memo: 'two' });
    const bulk = await testApp.call.body('POST', '/transactions/bulk', { ids: [atm.id], payee: 'Cash machine' });
    expect(bulk).toEqual({ changed: 0, skipped: [{ id: atm.id, reason: TRANSFER_PAYEE_FIXED }] });
    const other = await spend({ accountId: seeded.current, amount: -100 });
    expect(await patch(other.id, { payee: 'Cash machine', transferAccountId: seeded.cash })).toHaveProperty('status', 400);

    const { body: back } = await patch(atm.id, { categoryId: null, payee: 'Cash machine' });
    expect(back.payee).toBe('Cash machine');
    expect(back).not.toHaveProperty('originalPayee');
    await patch(atm.id, { transferAccountId: seeded.cash });
    expect(await patch(atm.id, { categoryId: null })).toHaveProperty('body.payee', 'Cash machine');
  });

  it('is one payee to list, search and sort by, which can’t be merged', async () => {
    await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    await spend({ accountId: seeded.current, amount: -3000, extra: { payee: 'To savings', transferAccountId: seeded.savings } });
    await spend({ accountId: seeded.current, amount: -500, extra: { payee: 'Zoo' } });
    await spend({ accountId: seeded.current, amount: -500, extra: { payee: 'Transfers' } });
    const updatedPayees = await testApp.call.body('GET', '/payees');
    const payees = updatedPayees.map((payee) => [payee.name, payee.count]);
    expect(payees).toEqual([
      ['Transfer', 4],
      ['Transfers', 1],
      ['Zoo', 1],
    ]);
    expect(await testApp.call.body('GET', '/payees/similar')).toEqual([]);
    expect(await testApp.call.status('POST', '/payees/merge', { payees: ['Transfer', 'Zoo'], name: 'Zoo' })).toBe(400);
    expect(await testApp.call.status('POST', '/payees/merge', { payees: ['Zoo'], name: 'Transfer' })).toBe(400);

    const found = async (query: string) => {
      const { items } = await testApp.call.body('GET', `/transactions?accountId=${seeded.current}&${query}`);
      return items.map((tx) => `${tx.payee} ${String(tx.amount)}`);
    };
    const foundResult = await found('q=payee%20%3D%20Transfer');
    expect(foundResult.toSorted(inTextOrder)).toEqual(['Transfer -2000', 'Transfer -3000']);
    expect(await found('q=atm')).toEqual(['Transfer -2000']);
    const updatedFoundResult = await found('sort=payee&order=asc');
    expect(updatedFoundResult.map((row) => row.split(' ', 1)[0])).toEqual(['Transfer', 'Transfer', 'Transfers', 'Zoo']);
  });

  it('leaves rules going by the name it came with, without renaming it', async () => {
    const atm = await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    const query = queryOf([{ type: 'text', field: 'payee', operator: 'is', value: 'ATM' }]);
    await testApp.call('POST', '/rules', { name: 'Name', query, payee: 'Cash machine' });
    await testApp.call('POST', '/rules', { name: 'To cash', query, categoryId: 'transfer', transferAccountId: seeded.cash });
    expect(await new Automation(testApp.repository).apply()).toMatchObject({ renamed: 0 });
    const why = await testApp.call.body('GET', `/transactions/${atm.id}/category-explanation`);
    expect(why.rules.map((rule) => rule.name)).toEqual(['Name', 'To cash']);
    expect(await patch(atm.id, { categoryId: null })).toHaveProperty('body.payee', 'ATM');
  });
});
