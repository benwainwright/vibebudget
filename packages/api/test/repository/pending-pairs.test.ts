import { SPLIT_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { awaiting, bankSends, inAccount, seeded, testApp, typeIn } from '#test/support/hand-entered-fixtures.ts';

const pending = (importId: string, fields: Record<string, unknown> = {}) => ({
  importId,
  date: '2026-12-15',
  amount: -1250,
  payee: 'PRET A MANGER',
  memo: '',
  ...fields,
});

const listPending = async () => await testApp.call.body('GET', '/pending');

describe('pairing with a pending payment', () => {
  it('pairs by hand, shows what was typed in on the payment, and becomes the bank’s when it settles', async () => {
    const { body: typed } = await typeIn({ payee: 'Lunch', amount: -2000, note: 'With Sam' });
    await testApp.repository.pending.replacePending(seeded.bankAccount, [
      pending('far', { payee: 'COSTA', amount: -1990, date: '2026-12-01' }),
      pending('near', { payee: 'COSTA', amount: -1990 }),
      pending('refund', { amount: 2000 }),
    ]);
    expect(await awaiting()).toEqual(['Lunch']);
    const options = await testApp.call.body('GET', `/transactions/${typed.id}/pending-options`);
    expect(options.map((payment) => payment.importId)).toEqual(['near', 'far']);

    const paired = await testApp.call('POST', `/transactions/${typed.id}/pair-pending`, {
      accountId: seeded.bankAccount,
      importId: 'near',
    });
    expect(paired.body).toMatchObject({ id: typed.id, awaitingBank: true, pendingImportId: 'near' });
    expect(await awaiting()).toEqual([]);
    const updatedPending = await listPending();
    expect(updatedPending.find((payment) => payment.importId === 'near')).toMatchObject({
      payee: 'Lunch',
      categoryId: seeded.food,
      typedId: typed.id,
    });
    const pendingOptions = await testApp.call.body('GET', `/transactions/${typed.id}/pending-options`);
    expect(pendingOptions.map((payment) => payment.importId)).toEqual(['far']);
    expect(await testApp.call.body('GET', '/dashboard')).toHaveProperty('toCategorise', [
      {
        key: `pending:${seeded.bankAccount}:far`,
        accountId: seeded.bankAccount,
        importId: 'far',
        date: '2026-12-01',
        amount: -1990,
        payee: 'COSTA',
        memo: '',
      },
      {
        key: `pending:${seeded.bankAccount}:refund`,
        accountId: seeded.bankAccount,
        importId: 'refund',
        date: '2026-12-15',
        amount: 2000,
        payee: 'PRET A MANGER',
        memo: '',
      },
    ]);
    expect(await inAccount()).toEqual([]);

    await testApp.repository.pending.replacePending(seeded.bankAccount, [pending('near', { payee: 'COSTA', amount: -1990 })]);
    expect(await awaiting()).toEqual([]);

    expect(await bankSends('near', { payee: 'COSTA', amount: -2100 })).toEqual([]);
    await testApp.repository.pending.replacePending(seeded.bankAccount, []);
    expect(await inAccount()).toEqual([
      expect.objectContaining({ id: typed.id, payee: 'Lunch', amount: -2100, note: 'With Sam', awaitingBank: false, source: 'bank' }),
    ]);
  });

  it('pairs by itself with a pending payment that is surely it, when added or when the payment arrives', async () => {
    await testApp.repository.pending.replacePending(seeded.bankAccount, [pending('p1')]);
    const { body: first } = await typeIn({});
    expect(first).toMatchObject({ awaitingBank: true, pendingImportId: 'p1' });

    const { body: second } = await typeIn({ payee: 'Costa', amount: -330 });
    expect(second.pendingImportId).toBeUndefined();
    await testApp.repository.pending.replacePending(seeded.bankAccount, [
      pending('p1'),
      pending('p2', { payee: 'COSTA COFFEE', amount: -330 }),
    ]);
    expect(await awaiting()).toEqual([]);
    const updatedPending = await listPending();
    expect(updatedPending.map((payment) => payment.typedId)).toEqual([first.id, second.id]);
    const { body: far } = await typeIn({ payee: 'Boots', amount: -700, date: '2026-12-12' });
    const { body: near } = await typeIn({ payee: 'Boots', amount: -700, date: '2026-12-15' });
    await testApp.repository.pending.replacePending(seeded.bankAccount, [
      pending('p1'),
      pending('p2', { payee: 'COSTA COFFEE', amount: -330 }),
      pending('p3', { payee: 'BOOTS', amount: -700 }),
    ]);
    const laterPending = await listPending();
    expect(laterPending.find((payment) => payment.importId === 'p3')!.typedId).toBe(near.id);
    expect(await awaiting()).toEqual([far.payee]);
  });

  it('waits for the bank again when the payment goes without settling, or settles under a new id', async () => {
    await testApp.repository.pending.replacePending(seeded.bankAccount, [pending('p1'), pending('p2', { payee: 'COSTA', amount: -330 })]);
    const { body: pret } = await typeIn({});
    const { body: costa } = await typeIn({ payee: 'Costa', amount: -330 });
    expect(pret.pendingImportId).toBe('p1');
    expect(costa.pendingImportId).toBe('p2');
    expect(await bankSends('booked', {})).toEqual([]);
    expect(await awaiting()).toEqual([]);
    await testApp.repository.pending.replacePending(seeded.bankAccount, [pending('other', { payee: 'TFL', amount: -280 })]);
    expect(await awaiting()).toEqual(['Costa']);
    await testApp.repository.pending.replacePending(seeded.bankAccount, []);
    expect(await awaiting()).toEqual(['Costa']);
  });

  it('changes the category of what was typed in when the payment’s is chosen', async () => {
    const { body: typed } = await typeIn({});
    await testApp.repository.pending.replacePending(seeded.bankAccount, [pending('p1')]);
    const chosen = await testApp.call('PUT', `/pending/${seeded.bankAccount}/p1`, { categoryId: seeded.fun, transferAccountId: null });
    expect(chosen.body).toMatchObject({ categoryId: seeded.fun, typedId: typed.id });
    expect(
      await testApp.call.status('PUT', `/pending/${seeded.bankAccount}/p1`, {
        categoryId: 'transfer',
        transferAccountId: seeded.cashAccount,
      }),
    ).toBe(400);

    const { body: split } = await typeIn({
      payee: 'Tesco',
      amount: -3000,
      categoryId: null,
      splits: [
        { categoryId: seeded.food, amount: -2000, payee: '' },
        { categoryId: seeded.fun, amount: -1000, payee: '' },
      ],
    });
    await testApp.repository.pending.replacePending(seeded.bankAccount, [pending('p1'), pending('p2', { payee: 'TESCO', amount: -3000 })]);
    expect(await testApp.call.body('GET', '/transactions/awaiting')).toEqual([]);
    const updatedPending = await listPending();
    expect(updatedPending.find((payment) => payment.importId === 'p2')).toMatchObject({
      categoryId: SPLIT_CATEGORY_ID,
      typedId: split.id,
    });
    expect(
      await testApp.call.status('PUT', `/pending/${seeded.bankAccount}/p2`, { categoryId: seeded.food, transferAccountId: null }),
    ).toBe(400);
  });

  it('turns away a payment that is gone, goes the other way or is taken, and a split for another amount', async () => {
    const { body: typed } = await typeIn({});
    const { body: other } = await typeIn({ payee: 'Other', amount: -999, date: '2026-11-01' });
    await testApp.repository.pending.replacePending(seeded.bankAccount, [
      pending('p1'),
      pending('in', { amount: 500 }),
      pending('big', { amount: -9999 }),
    ]);
    const pairPending = (id: string, importId: string) =>
      testApp.call('POST', `/transactions/${id}/pair-pending`, { accountId: seeded.bankAccount, importId });
    expect(await pairPending(typed.id, 'nope')).toHaveProperty('status', 404);
    expect(await pairPending(typed.id, 'in')).toHaveProperty('status', 400);
    expect(await pairPending(other.id, 'p1')).toHaveProperty('status', 400);
    expect(await pairPending(typed.id, 'p1')).toHaveProperty('status', 200);

    const { body: split } = await typeIn({
      payee: 'Tesco',
      amount: -3000,
      categoryId: null,
      date: '2026-11-01',
      splits: [
        { categoryId: seeded.food, amount: -2000, payee: '' },
        { categoryId: seeded.fun, amount: -1000, payee: '' },
      ],
    });
    expect(await pairPending(split.id, 'big')).toHaveProperty('status', 400);

    await testApp.repository.pending.replacePending(seeded.bankAccount, [
      pending('p1'),
      pending('even', { amount: -3000, date: '2026-11-01', payee: 'X' }),
    ]);
    expect(await pairPending(split.id, 'even')).toHaveProperty('status', 200);
    expect(await bankSends('even', { amount: -3100, date: '2026-11-01', payee: 'X' })).toEqual(['even']);
    await testApp.repository.pending.replacePending(seeded.bankAccount, [pending('p1')]);
    expect(await awaiting()).toEqual(['Tesco', 'Other']);
  });

  it('stops waiting for the payment when kept or paired with a settled transaction instead', async () => {
    await testApp.repository.pending.replacePending(seeded.bankAccount, [pending('p1'), pending('p2', { payee: 'COSTA', amount: -330 })]);
    const { body: pret } = await typeIn({});
    const { body: costa } = await typeIn({ payee: 'Costa', amount: -330 });
    const { pendingImportId } = await testApp.call.body('POST', `/transactions/${pret.id}/keep`);
    expect(pendingImportId).toBeUndefined();
    await bankSends('b1', { payee: 'SOMEWHERE', amount: -330, date: '2026-12-20' });
    const settled = await testApp.call.body('GET', `/transactions/${costa.id}/pair-options`);
    const paired = await testApp.call.body('POST', `/transactions/${costa.id}/pair`, { bankTransactionId: settled[0]!.id });
    expect(paired.pendingImportId).toBeUndefined();
    const updatedPending = await listPending();
    expect(updatedPending.every((payment) => payment.typedId === undefined)).toBe(true);
  });

  it('keeps the category chosen for a payment, not the split it was paired with, once that’s deleted', async () => {
    const payments = [pending('p1')];
    await testApp.repository.pending.replacePending(seeded.bankAccount, payments);
    await testApp.repository.pending.categorisePending({
      accountId: seeded.bankAccount,
      importId: 'p1',
      choice: { categoryId: seeded.food, transferAccountId: null },
    });
    const { body: typed } = await typeIn({
      splits: [
        { categoryId: seeded.food, amount: -250 },
        { categoryId: seeded.food, amount: -1000 },
      ],
    });
    expect(typed).toMatchObject({ pendingImportId: 'p1' });
    await testApp.repository.pending.replacePending(seeded.bankAccount, payments);
    await testApp.call('DELETE', `/transactions/${typed.id}`);
    expect(await listPending()).toMatchObject([{ importId: 'p1', categoryId: seeded.food, chosen: true }]);
    expect(await testApp.repository.pending.pendingSpending()).toMatchObject([{ categoryId: seeded.food, amount: -1250 }]);
  });
});
