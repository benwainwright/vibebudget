import { inTextOrder } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { errorIn } from '#test/support/call-api.ts';
import { perTest } from '#test/support/per-test.ts';
import { createTestApp } from '#test/support/test-app.ts';

const testApp = perTest(() => createTestApp());

const seeded = perTest(async () => {
  const account = await testApp.call.body('POST', '/accounts', {
    name: 'Current',
    type: 'current',
  });
  const accountId = account.id;
  const group = await testApp.call.body('POST', '/groups', { name: 'Bills' });
  const category = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Gym',
  });
  const bills = category.id;
  const updatedCategory = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Fun',
  });
  const fun = updatedCategory.id;
  const gym = await schedule({ name: 'Gym', categoryId: bills });
  return { accountId, bills, fun, gym };
});

const schedule = async (fields: Record<string, unknown>) => {
  const recurring = await testApp.call.body('POST', '/recurring', {
    frequency: 'monthly',
    amount: -3500,
    anchorDate: '2026-12-01',
    query: 'payee = "Gym"',
    ...fields,
  });
  return recurring.id;
};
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
}) => {
  const transaction = await testApp.call.body('POST', '/transactions', {
    accountId: seeded.accountId,
    payee,
    amount,
    date,
    ...extra,
  });
  return transaction.id;
};
const settle = ({
  transactionId,
  date = '2026-12-01',
  id = seeded.gym,
}: {
  transactionId: string | null;
  date?: string;
  id?: string;
}) => testApp.call('POST', `/recurring/${id}/payments/${date}`, { transactionId });
const undo = () => testApp.call('DELETE', `/recurring/${seeded.gym}/payments/2026-12-01`);
const options = async (id = seeded.gym) =>
  await testApp.call.body('GET', `/recurring/${id}/payments/2026-12-01/options`);
const payees = (list: { payee: string }[]) => list.map((option) => option.payee);
const overdue = async () => {
  const { upcoming } = await testApp.call.body('GET', '/dashboard');
  return upcoming.map((payment) => payment.date);
};
const summary = async () => {
  const recurring = await testApp.call.body('GET', '/recurring');
  return recurring.find((series) => series.id === seeded.gym);
};
const transaction = async (id: string) => {
  const { items } = await testApp.call.body('GET', '/transactions');
  return items.find((candidate) => candidate.id === id);
};

describe('dismissing an overdue payment', () => {
  it('takes that one payment off the home page, and can be undone', async () => {
    expect(await overdue()).toEqual(['2026-12-01']);
    expect(await settle({ transactionId: null })).toHaveProperty('status', 200);
    expect(await overdue()).toEqual([]);
    expect(await summary()).toMatchObject({
      matched: 0,
      lastDate: null,
      nextDue: '2027-01-01',
      settledByHand: { date: '2026-12-01', dismissed: true },
    });
    const { groups } = await testApp.call.body('GET', '/budget/2026-12');
    const line = groups[0]!.categories[0];
    expect(line!.scheduled).toMatchObject([{ date: '2026-12-01', status: 'dismissed' }]);
    expect(line!.billsShort).toBe(0);

    expect(await undo()).toHaveProperty('status', 200);
    expect(await overdue()).toEqual(['2026-12-01']);
    expect(await summary()).toMatchObject({ settledByHand: null });
    expect(await undo()).toHaveProperty('status', 404);
  });

  it('refuses a payment that isn’t overdue, or is already settled', async () => {
    expect(await settle({ transactionId: null, date: '2026-12-02' })).toHaveProperty('status', 400);
    expect(await settle({ transactionId: null, date: '2027-01-01' })).toHaveProperty('status', 400);
    expect(await settle({ transactionId: null, date: '2026-12-01', id: 'missing' })).toHaveProperty(
      'status',
      404,
    );
    expect(await settle({ transactionId: null })).toHaveProperty('status', 200);
    expect(errorIn(await settle({ transactionId: null }))).toBe(
      'That payment has already been matched or dismissed',
    );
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
    await testApp.call('PATCH', `/recurring/${seeded.gym}`, { query: 'payee = "Gym"' });
    expect(await summary()).toMatchObject({ matched: 2 });
    expect(await overdue()).toEqual(['2026-12-01']);
    const optionsResult = await options();
    expect(optionsResult.map((option) => option.id)).toEqual([late]);
    await settle({ transactionId: late });
    expect(await overdue()).toEqual([]);
    await undo();
    expect(await overdue()).toEqual(['2026-12-01']);
    expect(await transaction(late)).toMatchObject({ recurringId: seeded.gym });
  });

  it('joins the schedule and takes its category, for good', async () => {
    const paid = await spend({ payee: 'PURE GYM LTD', amount: -3700, date: '2026-12-12' });
    expect(await settle({ transactionId: paid })).toHaveProperty('status', 200);
    expect(await overdue()).toEqual([]);
    expect(await transaction(paid)).toMatchObject({
      recurringId: seeded.gym,
      categoryId: seeded.bills,
    });
    const matched = {
      matched: 1,
      lastDate: '2026-12-12',
      lastAmount: -3700,
      nextDue: '2027-01-01',
      settledByHand: { date: '2026-12-01', dismissed: false },
    };
    expect(await summary()).toMatchObject(matched);

    await testApp.call('PATCH', `/recurring/${seeded.gym}`, { query: 'payee = "The gym"' });
    await testApp.call('POST', '/rules', {
      name: 'Gym',
      query: 'payee ~ gym',
      categoryId: seeded.fun,
    });
    await testApp.call('POST', '/rules/apply');
    expect(await summary()).toMatchObject(matched);
    expect(await transaction(paid)).toMatchObject({
      recurringId: seeded.gym,
      categoryId: seeded.bills,
    });

    await undo();
    expect(await overdue()).toEqual(['2026-12-01']);
    expect(await transaction(paid)).toMatchObject({ recurringId: null, categoryId: seeded.bills });
  });

  it('keeps a category you chose, and gives none when the schedule has none', async () => {
    const chosen = await spend({
      payee: 'PURE GYM',
      amount: -3500,
      date: '2026-12-02',
      extra: { categoryId: seeded.fun },
    });
    await settle({ transactionId: chosen });
    expect(await transaction(chosen)).toMatchObject({
      recurringId: seeded.gym,
      categoryId: seeded.fun,
    });

    const plain = await schedule({ name: 'Plain', query: 'payee = "Plain"' });
    const other = await spend({ payee: 'Other', amount: -3500, date: '2026-12-02' });
    expect(payees(await options(plain))).toEqual(['Other']);
    await settle({ transactionId: other, date: '2026-12-01', id: plain });
    expect(await transaction(other)).toMatchObject({ recurringId: plain, categoryId: null });
  });

  it('refuses a transaction it couldn’t be, and is overdue again if the transaction is deleted', async () => {
    const wrong = await spend({ payee: 'Refund', amount: 3500, date: '2026-12-01' });
    expect(errorIn(await settle({ transactionId: wrong }))).toBe(
      'That transaction can’t be matched to this payment',
    );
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
    const typed = await testApp.call.body('POST', '/transactions/by-hand', {
      accountId: linked,
      date: '2026-12-14',
      amount: -3500,
      payee: 'Exercise',
      categoryId: seeded.fun,
    });
    const [bank] = await options();
    await settle({ transactionId: bank!.id });
    expect(
      await testApp.call.status('POST', `/transactions/${typed.id}/pair`, {
        bankTransactionId: bank!.id,
      }),
    ).toBe(200);
    expect(await overdue()).toEqual([]);
    expect(await summary()).toMatchObject({
      matched: 1,
      settledByHand: { date: '2026-12-01', dismissed: false },
    });
  });

  it('goes with an export', async () => {
    await settle({ transactionId: null });
    const file = await testApp.call.body('GET', '/export');
    expect(file.tables.settledPayments).toEqual([
      { recurringId: seeded.gym, date: '2026-12-01', transactionId: null },
    ]);
  });
});
