import { SPLIT_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;
let bankAccount: string;
let cashAccount: string;
let food: string;
let fun: string;

beforeEach(async () => {
  t = await createTestApp();
  await t.repository.createBankLink({
    id: 'link',
    provider: 'gocardless',
    requisitionId: 'req',
    institutionId: 'MOCK_BANK',
    institutionName: 'Mock Bank',
    status: 'linked',
    historyDays: 90,
    accessExpiresAt: '2027-03-14T12:00:00.000Z',
  });
  bankAccount = await t.repository.createLinkedAccount({ name: 'Current', currency: 'GBP', bankLinkId: 'link', externalId: 'ext' });
  cashAccount = (await t.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body.id;
  const group = (await t.call('POST', '/groups', { name: 'Everyday' })).body;
  food = (await t.call('POST', '/categories', { groupId: group.id, name: 'Food' })).body.id;
  fun = (await t.call('POST', '/categories', { groupId: group.id, name: 'Fun' })).body.id;
});
afterEach(async () => {
  await t.close();
});

const typeIn = (fields: Record<string, unknown>) =>
  t.call('POST', '/transactions/by-hand', {
    accountId: bankAccount,
    date: '2026-12-14',
    amount: -1250,
    payee: 'Pret',
    categoryId: food,
    ...fields,
  });
const bankSends = (importId: string, fields: Record<string, unknown> = {}) =>
  t.repository.importNew(bankAccount, [{ importId, date: '2026-12-15', amount: -1250, payee: 'PRET A MANGER', memo: 'card', ...fields }]);
const inAccount = async () => (await t.call('GET', `/transactions?accountId=${bankAccount}`)).body.items;

describe('transactions typed in by hand', () => {
  it('waits for the bank’s, then becomes it, keeping the payee and category typed in', async () => {
    const typed = (await typeIn({ note: 'Lunch with Sam' })).body;
    expect(typed).toMatchObject({ awaitingBank: true, source: 'manual', categoryId: food });
    expect((await t.call('GET', '/transactions/awaiting')).body.map((tx: { id: string }) => tx.id)).toEqual([typed.id]);

    // The bank's amount and date win.
    expect(await bankSends('b1', { amount: -1400 })).toEqual([]);
    expect(await inAccount()).toEqual([
      expect.objectContaining({
        id: typed.id,
        amount: -1400,
        date: '2026-12-15',
        payee: 'Pret',
        categoryId: food,
        note: 'Lunch with Sam',
        memo: 'card',
        awaitingBank: false,
        source: 'bank',
      }),
    ]);
    expect((await t.call('GET', '/transactions/awaiting')).body).toEqual([]);
    // Syncing again doesn't bring it back.
    expect(await bankSends('b1', { amount: -1400 })).toEqual([]);
    expect(await inAccount()).toHaveLength(1);
  });

  it('pairs the nearest of several waiting, and leaves alone one the bank sent before', async () => {
    await bankSends('old', { payee: 'COSTA', date: '2026-12-10', amount: -999 });
    const far = (await typeIn({ date: '2026-12-10' })).body;
    const near = (await typeIn({ date: '2026-12-14' })).body;
    // "old" again, as banks send recent days twice, with a new one.
    expect(await bankSends('old', { payee: 'COSTA', date: '2026-12-10', amount: -999 })).toEqual([]);
    await t.repository.importNew(bankAccount, [
      { importId: 'old', date: '2026-12-10', amount: -999, payee: 'COSTA', memo: '' },
      { importId: 'b1', date: '2026-12-15', amount: -1250, payee: 'PRET', memo: '' },
    ]);
    const awaiting = (await t.call('GET', '/transactions/awaiting')).body.map((tx: { id: string }) => tx.id);
    expect(awaiting).toEqual([far.id]);
    expect(near.awaitingBank).toBe(true);
  });

  it('doesn’t pair with a different payment, and doesn’t wait in an account the bank doesn’t send', async () => {
    await typeIn({});
    expect(await bankSends('b1', { payee: 'COSTA', amount: -1600 })).toEqual(['b1']);
    expect((await t.call('GET', '/transactions/awaiting')).body).toHaveLength(1);
    const cash = (await typeIn({ accountId: cashAccount })).body;
    expect(cash.awaitingBank).toBe(false);
  });

  it('pairs at once with one the bank sent already, dated the same day or later', async () => {
    await bankSends('earlier', { date: '2026-12-13' });
    await bankSends('later', { date: '2026-12-18' });
    await bankSends('b1');
    const typed = (await typeIn({})).body;
    expect(typed).toMatchObject({ awaitingBank: false, date: '2026-12-15', amount: -1250, payee: 'Pret' });
    expect((await inAccount()).map((tx: { date: string }) => tx.date)).toEqual(['2026-12-18', '2026-12-15', '2026-12-13']);
  });

  it('pairs by hand with any of the bank’s transactions near it, likeliest first', async () => {
    const typed = (await typeIn({ payee: 'Lunch', amount: -2000 })).body;
    await bankSends('costa', { payee: 'COSTA', amount: -1990, date: '2026-12-16' });
    await bankSends('pret', { amount: -2000, date: '2026-12-20' });
    await bankSends('refund', { amount: 2000 });
    await bankSends('old', { date: '2026-11-01' });
    const options = (await t.call('GET', `/transactions/${typed.id}/pair-options`)).body;
    expect(options.map((tx: { payee: string }) => tx.payee)).toEqual(['COSTA', 'PRET A MANGER']);

    const paired = (await t.call('POST', `/transactions/${typed.id}/pair`, { bankTransactionId: options[0].id })).body;
    expect(paired).toMatchObject({ id: typed.id, payee: 'Lunch', amount: -1990, date: '2026-12-16', awaitingBank: false });
    // The bank's one is gone, not left to count twice, and can't be paired again.
    expect((await inAccount()).map((tx: { payee: string }) => tx.payee).sort()).toEqual([
      'Lunch',
      'PRET A MANGER',
      'PRET A MANGER',
      'PRET A MANGER',
    ]);
    const again = (await typeIn({ date: '2026-12-25', payee: 'Other', amount: -7 })).body;
    expect((await t.call('POST', `/transactions/${again.id}/pair`, { bankTransactionId: paired.id })).status).toBe(400);
    expect((await t.call('POST', `/transactions/${paired.id}/pair`, { bankTransactionId: options[1].id })).status).toBe(400);
  });

  it('asks for a split’s parts to be changed when the bank’s amount is different', async () => {
    const typed = (
      await typeIn({
        amount: -3000,
        payee: 'Tesco',
        splits: [
          { categoryId: food, amount: -2000 },
          { categoryId: fun, amount: -1000, payee: 'Toy shop' },
        ],
      })
    ).body;
    expect(typed).toMatchObject({ categoryId: SPLIT_CATEGORY_ID, awaitingBank: true });
    expect(typed.splits).toHaveLength(2);
    // Not paired by itself, as the parts would stop adding up.
    expect(await bankSends('tesco', { payee: 'TESCO STORES', amount: -3200 })).toEqual(['tesco']);
    const [bank] = (await t.call('GET', `/transactions/${typed.id}/pair-options`)).body;
    expect((await t.call('POST', `/transactions/${typed.id}/pair`, { bankTransactionId: bank.id })).status).toBe(400);
    const paired = (
      await t.call('POST', `/transactions/${typed.id}/pair`, {
        bankTransactionId: bank.id,
        splits: [
          { categoryId: food, amount: -2200 },
          { categoryId: fun, amount: -1000, payee: 'Toy shop' },
        ],
      })
    ).body;
    expect(paired).toMatchObject({ amount: -3200, payee: 'Tesco', categoryId: SPLIT_CATEGORY_ID });
    expect(paired.splits.map((part: { amount: number }) => part.amount)).toEqual([-2200, -1000]);
  });

  it('pairs a split exactly, keeping its parts', async () => {
    const typed = (
      await typeIn({
        amount: -3000,
        payee: 'Tesco',
        splits: [
          { categoryId: food, amount: -2000 },
          { categoryId: fun, amount: -1000 },
        ],
      })
    ).body;
    await bankSends('tesco', { payee: 'TESCO', amount: -3000 });
    const [paired] = await inAccount();
    expect(paired).toMatchObject({ id: typed.id, categoryId: SPLIT_CATEGORY_ID });
    expect(paired.splits).toHaveLength(2);
  });

  it('can stop waiting, and turns away bad entries', async () => {
    const typed = (await typeIn({})).body;
    expect((await t.call('POST', `/transactions/${typed.id}/keep`)).body.awaitingBank).toBe(false);
    expect((await t.call('POST', `/transactions/${typed.id}/keep`)).status).toBe(400);
    expect((await t.call('GET', `/transactions/${typed.id}/pair-options`)).status).toBe(400);
    // Money in pairs only with money in.
    await bankSends('refund', { amount: 500, payee: 'REFUND' });
    const refund = (await typeIn({ amount: 500, payee: 'Shop refund', date: '2026-12-20' })).body;
    expect((await t.call('GET', `/transactions/${refund.id}/pair-options`)).body.map((tx: { amount: number }) => tx.amount)).toEqual([500]);
    expect((await typeIn({ payee: '' })).status).toBe(400);
    expect(
      (
        await typeIn({
          splits: [
            { categoryId: food, amount: -1 },
            { categoryId: fun, amount: -1 },
          ],
        })
      ).status,
    ).toBe(400);
  });
});
