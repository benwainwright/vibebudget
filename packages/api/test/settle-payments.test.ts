import { inTextOrder } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;
let accountId: string;
let bills: string;
let fun: string;
let gym: string;

beforeEach(async () => {
  testApp = await createTestApp();
  accountId = (await testApp.call('POST', '/accounts', { name: 'Current', type: 'current' })).body.id;
  const group = (await testApp.call('POST', '/groups', { name: 'Bills' })).body;
  bills = (await testApp.call('POST', '/categories', { groupId: group.id, name: 'Gym' })).body.id;
  fun = (await testApp.call('POST', '/categories', { groupId: group.id, name: 'Fun' })).body.id;
  gym = await schedule({ name: 'Gym', categoryId: bills });
});
afterEach(async () => {
  await testApp.close();
});

const schedule = async (fields: Record<string, unknown>) =>
  (
    await testApp.call('POST', '/recurring', {
      frequency: 'monthly',
      amount: -3500,
      anchorDate: '2026-12-01',
      query: 'payee = "Gym"',
      ...fields,
    })
  ).body.id as string;
const spend = async ({
  payee,
  amount,
  date,
  extra = {},
}: {
  payee: string;
  amount: number;
  date: string;
  extra?: Record<string, unknown>;
}) => (await testApp.call('POST', '/transactions', { accountId, payee, amount, date, ...extra })).body.id as string;
const settle = ({ transactionId, date = '2026-12-01', id = gym }: { transactionId: string | null; date?: string; id?: string }) =>
  testApp.call('POST', `/recurring/${id}/payments/${date}`, { transactionId });
const undo = (date = '2026-12-01') => testApp.call('DELETE', `/recurring/${gym}/payments/${date}`);
const options = async (id = gym, date = '2026-12-01') => (await testApp.call('GET', `/recurring/${id}/payments/${date}/options`)).body;
const payees = (list: { payee: string }[]) => list.map((option) => option.payee);
const overdue = async () => (await testApp.call('GET', '/dashboard')).body.upcoming.map((payment: { date: string }) => payment.date);
const summary = async () => (await testApp.call('GET', '/recurring')).body.find((series: { id: string }) => series.id === gym);
const transaction = async (id: string) =>
  (await testApp.call('GET', '/transactions')).body.items.find((candidate: { id: string }) => candidate.id === id);

describe('dismissing an overdue payment', () => {
  it('takes that one payment off the home page, and can be undone', async () => {
    expect(await overdue()).toEqual(['2026-12-01']);
    expect((await settle({ transactionId: null })).status).toBe(200);
    expect(await overdue()).toEqual([]);
    expect(await summary()).toMatchObject({
      matched: 0,
      lastDate: null,
      nextDue: '2027-01-01',
      settledByHand: { date: '2026-12-01', dismissed: true },
    });
    const line = (await testApp.call('GET', '/budget/2026-12')).body.groups[0].categories[0];
    expect(line.scheduled).toMatchObject([{ date: '2026-12-01', status: 'dismissed' }]);
    expect(line.billsShort).toBe(0);

    expect((await undo()).status).toBe(200);
    expect(await overdue()).toEqual(['2026-12-01']);
    expect(await summary()).toMatchObject({ settledByHand: null });
    expect((await undo()).status).toBe(404);
  });

  it('refuses a payment that isn’t overdue, or is already settled', async () => {
    expect((await settle({ transactionId: null, date: '2026-12-02' })).status).toBe(400);
    expect((await settle({ transactionId: null, date: '2027-01-01' })).status).toBe(400);
    expect((await settle({ transactionId: null, date: '2026-12-01', id: 'missing' })).status).toBe(404);
    expect((await settle({ transactionId: null })).status).toBe(200);
    expect((await settle({ transactionId: null })).body.error).toBe('That payment has already been matched or dismissed');
  });
});

describe('matching an overdue payment to a transaction', () => {
  it('offers what could be it, likeliest first', async () => {
    await spend({ payee: 'Landlord', amount: -3500, date: '2026-12-01' });
    await schedule({ name: 'Rent', query: 'payee = "Landlord"', categoryId: null });
    await spend({ payee: 'Coffee', amount: -300, date: '2026-12-02' });
    await spend({ payee: 'PURE GYM LTD', amount: -3700, date: '2026-12-05' });
    await spend({ payee: 'Refund', amount: 3500, date: '2026-12-01' });
    await spend({ payee: 'Long ago', amount: -3500, date: '2026-10-01' });
    expect(payees(await options())).toEqual(['PURE GYM LTD', 'Coffee']);
  });

  it('offers either way for a payment of any amount, and money in for money in', async () => {
    await spend({ payee: 'Coffee', amount: -300, date: '2026-12-02' });
    await spend({ payee: 'Refund', amount: 3500, date: '2026-12-01' });
    const any = await schedule({ name: 'Any', amount: null, query: 'payee = "Any"' });
    expect(payees(await options(any)).toSorted(inTextOrder)).toEqual(['Coffee', 'Refund']);
    const pay = await schedule({ name: 'Pay', amount: 200_000, query: 'payee = "Pay"' });
    expect(payees(await options(pay))).toEqual(['Refund']);
  });

  it('offers one the schedule recognised but that came too late to count', async () => {
    const late = await spend({ payee: 'Gym', amount: -3500, date: '2026-12-12' });
    await spend({ payee: 'Gym', amount: -3500, date: '2026-11-03' });
    await testApp.call('PATCH', `/recurring/${gym}`, { query: 'payee = "Gym"' });
    expect(await summary()).toMatchObject({ matched: 2 });
    expect(await overdue()).toEqual(['2026-12-01']);
    expect((await options()).map((option: { id: string }) => option.id)).toEqual([late]);
    await settle({ transactionId: late });
    expect(await overdue()).toEqual([]);
    await undo();
    expect(await overdue()).toEqual(['2026-12-01']);
    expect(await transaction(late)).toMatchObject({ recurringId: gym });
  });

  it('joins the schedule and takes its category, for good', async () => {
    const paid = await spend({ payee: 'PURE GYM LTD', amount: -3700, date: '2026-12-12' });
    expect((await settle({ transactionId: paid })).status).toBe(200);
    expect(await overdue()).toEqual([]);
    expect(await transaction(paid)).toMatchObject({ recurringId: gym, categoryId: bills });
    const matched = {
      matched: 1,
      lastDate: '2026-12-12',
      lastAmount: -3700,
      nextDue: '2027-01-01',
      settledByHand: { date: '2026-12-01', dismissed: false },
    };
    expect(await summary()).toMatchObject(matched);

    await testApp.call('PATCH', `/recurring/${gym}`, { query: 'payee = "The gym"' });
    await testApp.call('POST', '/rules', { name: 'Gym', query: 'payee ~ gym', categoryId: fun });
    await testApp.call('POST', '/rules/apply');
    expect(await summary()).toMatchObject(matched);
    expect(await transaction(paid)).toMatchObject({ recurringId: gym, categoryId: bills });

    await undo();
    expect(await overdue()).toEqual(['2026-12-01']);
    expect(await transaction(paid)).toMatchObject({ recurringId: null, categoryId: bills });
  });

  it('keeps a category you chose, and gives none when the schedule has none', async () => {
    const chosen = await spend({ payee: 'PURE GYM', amount: -3500, date: '2026-12-02', extra: { categoryId: fun } });
    await settle({ transactionId: chosen });
    expect(await transaction(chosen)).toMatchObject({ recurringId: gym, categoryId: fun });

    const plain = await schedule({ name: 'Plain', query: 'payee = "Plain"' });
    const other = await spend({ payee: 'Other', amount: -3500, date: '2026-12-02' });
    expect(payees(await options(plain))).toEqual(['Other']);
    await settle({ transactionId: other, date: '2026-12-01', id: plain });
    expect(await transaction(other)).toMatchObject({ recurringId: plain, categoryId: null });
  });

  it('refuses a transaction it couldn’t be, and is overdue again if the transaction is deleted', async () => {
    const wrong = await spend({ payee: 'Refund', amount: 3500, date: '2026-12-01' });
    expect((await settle({ transactionId: wrong })).body.error).toBe('That transaction can’t be matched to this payment');
    const paid = await spend({ payee: 'PURE GYM', amount: -3500, date: '2026-12-02' });
    await settle({ transactionId: paid });
    expect(await overdue()).toEqual([]);
    await testApp.call('DELETE', `/transactions/${paid}`);
    expect(await overdue()).toEqual(['2026-12-01']);
  });

  it('stays matched when the bank’s transaction is paired with one typed in', async () => {
    await testApp.repository.bankLinks.createBankLink({
      id: 'link',
      externalId: 'user',
      status: 'linked',
      historyDays: 90,
      accessExpiresAt: '2027-03-14T12:00:00.000Z',
    });
    const linked = await testApp.repository.bankLinks.createLinkedAccount({
      name: 'Bank',
      currency: 'GBP',
      bankLinkId: 'link',
      externalId: 'ext',
    });
    await testApp.repository.imports.importNew(linked, [
      { importId: 'b1', date: '2026-12-10', amount: -3600, payee: 'PG DIRECT', memo: '' },
    ]);
    const typed = (
      await testApp.call('POST', '/transactions/by-hand', {
        accountId: linked,
        date: '2026-12-14',
        amount: -3500,
        payee: 'Exercise',
        categoryId: fun,
      })
    ).body;
    const [bank] = await options();
    await settle({ transactionId: bank.id });
    expect((await testApp.call('POST', `/transactions/${String(typed.id)}/pair`, { bankTransactionId: bank.id })).status).toBe(200);
    expect(await overdue()).toEqual([]);
    expect(await summary()).toMatchObject({ matched: 1, settledByHand: { date: '2026-12-01', dismissed: false } });
  });

  it('goes with an export', async () => {
    await settle({ transactionId: null });
    const file = (await testApp.call('GET', '/export')).body;
    expect(file.tables.settledPayments).toEqual([{ recurringId: gym, date: '2026-12-01', transactionId: null }]);
  });
});
