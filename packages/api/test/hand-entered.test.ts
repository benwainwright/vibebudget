import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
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
  await t.repository.bankLinks.createBankLink({
    id: 'link',
    externalId: 'user',
    status: 'linked',
    historyDays: 90,
    accessExpiresAt: '2027-03-14T12:00:00.000Z',
  });
  bankAccount = await t.repository.bankLinks.createLinkedAccount({
    name: 'Current',
    currency: 'GBP',
    bankLinkId: 'link',
    externalId: 'ext',
  });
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
  t.repository.imports.importNew(bankAccount, [
    { importId, date: '2026-12-15', amount: -1250, payee: 'PRET A MANGER', memo: 'card', ...fields },
  ]);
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
    await t.repository.imports.importNew(bankAccount, [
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
    const options = (await t.call('GET', `/transactions/${String(typed.id)}/pair-options`)).body;
    expect(options.map((tx: { payee: string }) => tx.payee)).toEqual(['COSTA', 'PRET A MANGER']);

    const paired = (await t.call('POST', `/transactions/${String(typed.id)}/pair`, { bankTransactionId: options[0].id })).body;
    expect(paired).toMatchObject({ id: typed.id, payee: 'Lunch', amount: -1990, date: '2026-12-16', awaitingBank: false });
    // The bank's one is gone, not left to count twice, and can't be paired again.
    expect((await inAccount()).map((tx: { payee: string }) => tx.payee).sort()).toEqual([
      'Lunch',
      'PRET A MANGER',
      'PRET A MANGER',
      'PRET A MANGER',
    ]);
    const again = (await typeIn({ date: '2026-12-25', payee: 'Other', amount: -7 })).body;
    expect((await t.call('POST', `/transactions/${String(again.id)}/pair`, { bankTransactionId: paired.id })).status).toBe(400);
    expect((await t.call('POST', `/transactions/${String(paired.id)}/pair`, { bankTransactionId: options[1].id })).status).toBe(400);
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
    const [bank] = (await t.call('GET', `/transactions/${String(typed.id)}/pair-options`)).body;
    expect((await t.call('POST', `/transactions/${String(typed.id)}/pair`, { bankTransactionId: bank.id })).status).toBe(400);
    const paired = (
      await t.call('POST', `/transactions/${String(typed.id)}/pair`, {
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
    expect((await t.call('POST', `/transactions/${String(typed.id)}/keep`)).body.awaitingBank).toBe(false);
    expect((await t.call('POST', `/transactions/${String(typed.id)}/keep`)).status).toBe(400);
    expect((await t.call('GET', `/transactions/${String(typed.id)}/pair-options`)).status).toBe(400);
    // Money in pairs only with money in.
    await bankSends('refund', { amount: 500, payee: 'REFUND' });
    const refund = (await typeIn({ amount: 500, payee: 'Shop refund', date: '2026-12-20' })).body;
    expect(
      (await t.call('GET', `/transactions/${String(refund.id)}/pair-options`)).body.map((tx: { amount: number }) => tx.amount),
    ).toEqual([500]);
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

describe('typed in and waiting, off the books', () => {
  const balance = async () => (await t.call('GET', '/accounts')).body.find((account: { id: string }) => account.id === bankAccount).balance;
  const activity = async (month = '2026-12') =>
    (await t.call('GET', `/budget/${month}`)).body.groups
      .flatMap((group: { categories: { id: string; activity: number }[] }) => group.categories)
      .find((line: { id: string }) => line.id === food).activity;

  it('counts towards nothing until it’s paired or kept, then counts once', async () => {
    await bankSends('first', { payee: 'COSTA', amount: -500, date: '2026-12-01', categoryId: food });
    const typed = (await typeIn({})).body;
    expect(await balance()).toBe(-500);
    expect(await activity()).toBe(-500);
    expect((await inAccount()).map((tx: { payee: string }) => tx.payee)).toEqual(['COSTA']);
    expect((await t.call('GET', '/reports/spending?from=2026-12&to=2026-12')).body.rows).toEqual([
      expect.objectContaining({ categoryId: food, amounts: [500] }),
    ]);
    expect((await t.call('GET', '/dashboard')).body.toCategorise).toEqual([]);

    await bankSends('b1');
    expect(await balance()).toBe(-1750);
    expect(await activity()).toBe(-1750);
    expect((await inAccount()).map((tx: { id: string }) => tx.id)).toContain(typed.id);

    const kept = (await typeIn({ payee: 'Window cleaner', amount: -2000, date: '2026-12-02' })).body;
    expect(await balance()).toBe(-1750);
    await t.call('POST', `/transactions/${String(kept.id)}/keep`);
    expect(await balance()).toBe(-3750);
  });
});

describe('pairing with a pending payment', () => {
  const pending = (importId: string, fields: Record<string, unknown> = {}) => ({
    importId,
    date: '2026-12-15',
    amount: -1250,
    payee: 'PRET A MANGER',
    memo: '',
    ...fields,
  });
  const awaiting = async () => (await t.call('GET', '/transactions/awaiting')).body.map((tx: { payee: string }) => tx.payee);
  const listPending = async () => (await t.call('GET', '/pending')).body;

  it('pairs by hand, shows what was typed in on the payment, and becomes the bank’s when it settles', async () => {
    const typed = (await typeIn({ payee: 'Lunch', amount: -2000, note: 'With Sam' })).body;
    await t.repository.pending.replacePending(bankAccount, [
      pending('far', { payee: 'COSTA', amount: -1990, date: '2026-12-01' }),
      pending('near', { payee: 'COSTA', amount: -1990 }),
      pending('refund', { amount: 2000 }),
    ]);
    // Nothing pending is surely it, so it still waits.
    expect(await awaiting()).toEqual(['Lunch']);
    const options = (await t.call('GET', `/transactions/${String(typed.id)}/pending-options`)).body;
    expect(options.map((payment: { importId: string }) => payment.importId)).toEqual(['near', 'far']);

    const paired = await t.call('POST', `/transactions/${String(typed.id)}/pair-pending`, { accountId: bankAccount, importId: 'near' });
    expect(paired.body).toMatchObject({ id: typed.id, awaitingBank: true, pendingImportId: 'near' });
    expect(await awaiting()).toEqual([]);
    expect((await listPending()).find((payment: { importId: string }) => payment.importId === 'near')).toMatchObject({
      payee: 'Lunch',
      categoryId: food,
      typedId: typed.id,
    });
    // Taken, so not offered again, and the payment's category is what was typed in.
    expect(
      (await t.call('GET', `/transactions/${String(typed.id)}/pending-options`)).body.map((p: { importId: string }) => p.importId),
    ).toEqual(['far']);
    // Only the two not paired have no category.
    expect((await t.call('GET', '/dashboard')).body.toCategorise).toEqual([
      {
        key: `pending:${bankAccount}:far`,
        accountId: bankAccount,
        importId: 'far',
        date: '2026-12-01',
        amount: -1990,
        payee: 'COSTA',
        memo: '',
      },
      {
        key: `pending:${bankAccount}:refund`,
        accountId: bankAccount,
        importId: 'refund',
        date: '2026-12-15',
        amount: 2000,
        payee: 'PRET A MANGER',
        memo: '',
      },
    ]);
    expect(await inAccount()).toEqual([]);

    // Still pending at the next sync, it stays paired.
    await t.repository.pending.replacePending(bankAccount, [pending('near', { payee: 'COSTA', amount: -1990 })]);
    expect(await awaiting()).toEqual([]);

    // Settled, perhaps for another amount, it becomes the bank's: a sync brings in what settled, then what's still pending.
    expect(await bankSends('near', { payee: 'COSTA', amount: -2100 })).toEqual([]);
    await t.repository.pending.replacePending(bankAccount, []);
    expect(await inAccount()).toEqual([
      expect.objectContaining({ id: typed.id, payee: 'Lunch', amount: -2100, note: 'With Sam', awaitingBank: false, source: 'bank' }),
    ]);
  });

  it('pairs by itself with a pending payment that is surely it, when added or when the payment arrives', async () => {
    await t.repository.pending.replacePending(bankAccount, [pending('p1')]);
    const first = (await typeIn({})).body;
    expect(first).toMatchObject({ awaitingBank: true, pendingImportId: 'p1' });

    const second = (await typeIn({ payee: 'Costa', amount: -330 })).body;
    expect(second.pendingImportId).toBeUndefined();
    await t.repository.pending.replacePending(bankAccount, [pending('p1'), pending('p2', { payee: 'COSTA COFFEE', amount: -330 })]);
    expect(await awaiting()).toEqual([]);
    expect((await listPending()).map((payment: { typedId?: string }) => payment.typedId)).toEqual([first.id, second.id]);
    // Of two that could be it, the nearer.
    const far = (await typeIn({ payee: 'Boots', amount: -700, date: '2026-12-12' })).body;
    const near = (await typeIn({ payee: 'Boots', amount: -700, date: '2026-12-15' })).body;
    await t.repository.pending.replacePending(bankAccount, [
      pending('p1'),
      pending('p2', { payee: 'COSTA COFFEE', amount: -330 }),
      pending('p3', { payee: 'BOOTS', amount: -700 }),
    ]);
    expect((await listPending()).find((payment: { importId: string }) => payment.importId === 'p3').typedId).toBe(near.id);
    expect(await awaiting()).toEqual([far.payee]);
  });

  it('waits for the bank again when the payment goes without settling, or settles under a new id', async () => {
    await t.repository.pending.replacePending(bankAccount, [pending('p1'), pending('p2', { payee: 'COSTA', amount: -330 })]);
    const pret = (await typeIn({})).body;
    const costa = (await typeIn({ payee: 'Costa', amount: -330 })).body;
    expect(pret.pendingImportId).toBe('p1');
    expect(costa.pendingImportId).toBe('p2');
    // Some banks give a payment a new id once it's booked: it's still surely the one typed in.
    expect(await bankSends('booked', {})).toEqual([]);
    expect(await awaiting()).toEqual([]);
    // The other was cancelled.
    await t.repository.pending.replacePending(bankAccount, [pending('other', { payee: 'TFL', amount: -280 })]);
    expect(await awaiting()).toEqual(['Costa']);
    await t.repository.pending.replacePending(bankAccount, []);
    expect(await awaiting()).toEqual(['Costa']);
  });

  it('changes the category of what was typed in when the payment’s is chosen', async () => {
    const typed = (await typeIn({})).body;
    await t.repository.pending.replacePending(bankAccount, [pending('p1')]);
    const chosen = await t.call('PUT', `/pending/${bankAccount}/p1`, { categoryId: fun, transferAccountId: null });
    expect(chosen.body).toMatchObject({ categoryId: fun, typedId: typed.id });
    expect((await t.call('PUT', `/pending/${bankAccount}/p1`, { categoryId: 'transfer', transferAccountId: cashAccount })).status).toBe(
      400,
    );

    const split = (
      await typeIn({
        payee: 'Tesco',
        amount: -3000,
        categoryId: null,
        splits: [
          { categoryId: food, amount: -2000, payee: '' },
          { categoryId: fun, amount: -1000, payee: '' },
        ],
      })
    ).body;
    await t.repository.pending.replacePending(bankAccount, [pending('p1'), pending('p2', { payee: 'TESCO', amount: -3000 })]);
    expect((await t.call('GET', '/transactions/awaiting')).body).toEqual([]);
    expect((await listPending()).find((p: { importId: string }) => p.importId === 'p2')).toMatchObject({
      categoryId: SPLIT_CATEGORY_ID,
      typedId: split.id,
    });
    expect((await t.call('PUT', `/pending/${bankAccount}/p2`, { categoryId: food, transferAccountId: null })).status).toBe(400);
  });

  it('turns away a payment that is gone, goes the other way or is taken, and a split for another amount', async () => {
    const typed = (await typeIn({})).body;
    const other = (await typeIn({ payee: 'Other', amount: -999, date: '2026-11-01' })).body;
    await t.repository.pending.replacePending(bankAccount, [
      pending('p1'),
      pending('in', { amount: 500 }),
      pending('big', { amount: -9999 }),
    ]);
    const pairPending = (id: string, importId: string) =>
      t.call('POST', `/transactions/${id}/pair-pending`, { accountId: bankAccount, importId });
    expect((await pairPending(typed.id, 'nope')).status).toBe(404);
    expect((await pairPending(typed.id, 'in')).status).toBe(400);
    expect((await pairPending(other.id, 'p1')).status).toBe(400);
    // Pairing again with the one it has is fine.
    expect((await pairPending(typed.id, 'p1')).status).toBe(200);

    const split = (
      await typeIn({
        payee: 'Tesco',
        amount: -3000,
        categoryId: null,
        date: '2026-11-01',
        splits: [
          { categoryId: food, amount: -2000, payee: '' },
          { categoryId: fun, amount: -1000, payee: '' },
        ],
      })
    ).body;
    expect((await pairPending(split.id, 'big')).status).toBe(400);

    // A split paired with a payment that settles for another amount waits to have its parts changed.
    await t.repository.pending.replacePending(bankAccount, [
      pending('p1'),
      pending('even', { amount: -3000, date: '2026-11-01', payee: 'X' }),
    ]);
    expect((await pairPending(split.id, 'even')).status).toBe(200);
    expect(await bankSends('even', { amount: -3100, date: '2026-11-01', payee: 'X' })).toEqual(['even']);
    await t.repository.pending.replacePending(bankAccount, [pending('p1')]);
    expect(await awaiting()).toEqual(['Tesco', 'Other']);
  });

  it('stops waiting for the payment when kept or paired with a settled transaction instead', async () => {
    await t.repository.pending.replacePending(bankAccount, [pending('p1'), pending('p2', { payee: 'COSTA', amount: -330 })]);
    const pret = (await typeIn({})).body;
    const costa = (await typeIn({ payee: 'Costa', amount: -330 })).body;
    expect((await t.call('POST', `/transactions/${String(pret.id)}/keep`)).body.pendingImportId).toBeUndefined();
    await bankSends('b1', { payee: 'SOMEWHERE', amount: -330, date: '2026-12-20' });
    const settled = (await t.call('GET', `/transactions/${String(costa.id)}/pair-options`)).body;
    const paired = (await t.call('POST', `/transactions/${String(costa.id)}/pair`, { bankTransactionId: settled[0].id })).body;
    expect(paired.pendingImportId).toBeUndefined();
    expect((await listPending()).every((payment: { typedId?: string }) => payment.typedId === undefined)).toBe(true);
  });
});

describe('one typed in without a category', () => {
  it('takes the one rules gave the bank’s, arriving after it or before', async () => {
    const later = (await typeIn({ categoryId: null })).body;
    await bankSends('b1', { categoryId: fun });
    expect((await inAccount()).find((tx: { id: string }) => tx.id === later.id)).toMatchObject({ categoryId: fun, categoryByHand: false });

    await bankSends('b2', { payee: 'Boots', amount: -700, categoryId: fun, categoryByHand: true });
    const before = (await typeIn({ categoryId: null, payee: 'Chemist', amount: -650, date: '2026-12-13' })).body;
    const [bank] = (await inAccount()).filter((tx: { payee: string }) => tx.payee === 'Boots');
    const paired = await t.call('POST', `/transactions/${String(before.id)}/pair`, { bankTransactionId: bank.id });
    expect(paired).toMatchObject({ status: 200, body: { categoryId: fun, categoryByHand: true, payee: 'Chemist' } });
  });

  it('stays without one when the bank’s has none, or is a transfer', async () => {
    const typed = (await typeIn({ categoryId: null })).body;
    await bankSends('b1', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cashAccount });
    const other = (await typeIn({ categoryId: null, payee: 'Costa', amount: -300 })).body;
    await bankSends('b2', { payee: 'COSTA', amount: -300 });
    for (const { id } of [typed, other]) {
      expect((await inAccount()).find((tx: { id: string }) => tx.id === id)).toMatchObject({ categoryId: null, transferAccountId: null });
    }
  });
});

describe('one still waiting for the bank’s', () => {
  it('can’t be a transfer, whole or in part, as it isn’t on the books yet', async () => {
    const { id } = (await typeIn({})).body;
    const refused = { status: 400, body: { error: expect.stringContaining('waiting for the bank') } };
    expect(await t.call('PATCH', `/transactions/${String(id)}`, { transferAccountId: cashAccount })).toMatchObject(refused);
    expect(
      await t.call('PUT', `/transactions/${String(id)}/splits`, {
        splits: [
          { categoryId: food, amount: -1000 },
          { categoryId: TRANSFER_CATEGORY_ID, amount: -250, transferAccountId: cashAccount },
        ],
      }),
    ).toMatchObject(refused);
    expect((await t.call('GET', `/transactions?accountId=${cashAccount}`)).body.items).toEqual([]);
  });
});
