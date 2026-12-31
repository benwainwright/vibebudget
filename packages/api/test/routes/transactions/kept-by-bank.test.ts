import { BANK_KEEPS_TRANSACTIONS, BANK_SETS_AMOUNT_AND_DATE } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { bankSends, inAccount, seeded, testApp, typeIn } from '#test/support/hand-entered-fixtures.ts';

const fromBank = async () => {
  await bankSends('one');
  const [sent] = await inAccount();
  return sent!.id;
};

const inCash = async () => {
  const { id } = await testApp.call.body('POST', '/transactions', {
    accountId: seeded.cashAccount,
    date: '2026-12-14',
    amount: -500,
    payee: 'Market',
  });
  return id;
};

describe('a transaction in an account linked to the bank', () => {
  it('can’t be deleted, alone or with others', async () => {
    const id = await fromBank();
    const market = await inCash();
    expect(await testApp.call.error('DELETE', `/transactions/${id}`)).toBe(BANK_KEEPS_TRANSACTIONS);
    const { body } = await testApp.call('POST', '/transactions/bulk-delete', { ids: [id, market] });
    expect(body).toEqual({ changed: 1, skipped: [{ id, reason: BANK_KEEPS_TRANSACTIONS }] });
    expect(await inAccount()).toEqual<unknown>([expect.objectContaining({ id })]);
  });

  it('keeps its amount and date, whatever else changes', async () => {
    const id = await fromBank();
    expect(await testApp.call.error('PATCH', `/transactions/${id}`, { amount: -1, note: 'Mine' })).toBe(BANK_SETS_AMOUNT_AND_DATE);
    expect(await testApp.call.error('PATCH', `/transactions/${id}`, { date: '2026-12-01', note: 'Mine' })).toBe(BANK_SETS_AMOUNT_AND_DATE);
    expect(await inAccount()).toEqual<unknown>([expect.objectContaining({ amount: -1250, date: '2026-12-15', note: '' })]);
    const changes = { amount: -1250, date: '2026-12-15', note: 'Mine', payee: 'Pret', categoryId: seeded.food };
    expect(await testApp.call.body('PATCH', `/transactions/${id}`, changes)).toMatchObject(changes);
  });

  it('can be split', async () => {
    const id = await fromBank();
    const splits = [
      { categoryId: seeded.food, amount: -1000 },
      { categoryId: seeded.fun, amount: -250 },
    ];
    expect(await testApp.call.status('PUT', `/transactions/${id}/splits`, { splits })).toBe(200);
  });

  it('can be changed and deleted while it waits for the bank, but not once it’s kept without', async () => {
    const { body: waiting } = await typeIn({ payee: 'Window cleaner' });
    expect(await testApp.call.body('PATCH', `/transactions/${waiting.id}`, { amount: -1500, date: '2026-12-13' })).toMatchObject({
      amount: -1500,
      date: '2026-12-13',
    });
    expect(await testApp.call.status('DELETE', `/transactions/${waiting.id}`)).toBe(200);
    const { body: kept } = await typeIn({ payee: 'Window cleaner' });
    await testApp.call('POST', `/transactions/${kept.id}/keep`);
    expect(await testApp.call.error('PATCH', `/transactions/${kept.id}`, { amount: -1500 })).toBe(BANK_SETS_AMOUNT_AND_DATE);
    expect(await testApp.call.error('DELETE', `/transactions/${kept.id}`)).toBe(BANK_KEEPS_TRANSACTIONS);
  });

  it('can be changed and deleted once the account is unlinked', async () => {
    const id = await fromBank();
    await testApp.call('POST', `/accounts/${seeded.bankAccount}/unlink`);
    expect(await testApp.call.body('PATCH', `/transactions/${id}`, { amount: -1 })).toMatchObject({ amount: -1 });
    expect(await testApp.call.status('DELETE', `/transactions/${id}`)).toBe(200);
  });
});
