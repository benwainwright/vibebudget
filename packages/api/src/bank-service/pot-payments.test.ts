import { expect, vi, describe, beforeEach, it, afterEach } from 'vitest';
import { wrapTransactions } from '../test/wrap-monzo.ts';
import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { databaseOf } from '../test/repository.ts';
import { sql } from 'drizzle-orm';
import { monzoApp, seeded, clock, at, sync, accounts } from '../test/pot-payments-fixtures.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

interface Item {
  id: string;
  accountId: string;
  payee: string;
  amount: number;
  categoryId: string | null;
}

const post = (path: string, body: unknown = {}) =>
  monzoApp.monzoMock.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function pay({ name, amount, pending = false }: { name: string; amount: string; pending?: boolean }) {
  expect(await post(`/mock/pots/pot_mock_holiday/payments`, { name, amount, pending })).toHaveProperty('status', 201);
}

const holiday = async () => {
  const accountsResult = await accounts();
  return accountsResult.find((candidate) => candidate.pot && candidate.name === 'Holiday')!;
};

const ledger = async () => {
  const { id } = await holiday();
  const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${id}`);
  return (items as Item[]).map((item) => [item.payee, item.amount, item.categoryId]);
};

async function tripsCategory() {
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Trips' });
  const made = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Trips' });
  await monzoApp.call('PATCH', `/categories/${made.id}`, { potId: 'pot_mock_holiday' });
  return made.id;
}

function onTheClock() {
  wrapTransactions(async (ask, asked) => {
    if (!asked.accountId.startsWith('acc_pot_')) {
      return ask(asked);
    }
    const listed = await ask({ ...asked, since: '2026-12-01T00:00:00Z' });
    return listed.map((payment) => ({ ...payment, created: clock.paidAt })).filter((payment) => payment.created >= asked.since);
  });
}

describe('card payments made from a pot', () => {
  beforeEach(onTheClock);

  it('come into the pot’s ledger at the next sync, once, and count as spending', async () => {
    const trips = await tripsCategory();
    await monzoApp.call('POST', '/rules', { name: 'Trains', query: 'payee = "Train Co"', categoryId: trips });
    await pay({ name: 'Train Co', amount: '-20.00' });
    expect(await sync()).toHaveProperty('imported', 1);
    expect(await ledger()).toEqual([
      ['Train Co', -2000, trips],
      ['Transfer', 10_000, TRANSFER_CATEGORY_ID],
    ]);
    expect(await holiday()).toMatchObject({ balance: 8000, bankBalance: 8000 });
    expect(await sync()).toHaveProperty('imported', 0);
    expect(await holiday()).toHaveProperty('balance', 8000);
    const accountsResult = await accounts();
    const main = accountsResult.find((candidate) => candidate.id === seeded.monzo)!;
    expect(main.balance).toBe(main.bankBalance);
  });

  it('show as pending until they settle, keeping the category chosen meanwhile', async () => {
    const trips = await tripsCategory();
    await pay({ name: 'Hotel', amount: '-30.00', pending: true });
    expect(await sync()).toHaveProperty('imported', 0);
    const { id } = await holiday();
    const [pending] = await monzoApp.call.body('GET', `/pending?accountId=${id}`);
    expect(pending).toMatchObject({ payee: 'Hotel', amount: -3000 });
    expect(await holiday()).toMatchObject({ balance: 10_000, bankBalance: 10_000 });

    await monzoApp.call('PUT', `/pending/${id}/${pending!.importId}`, { categoryId: trips, transferAccountId: null });
    await post('/mock/settle');
    const { imported } = await sync();
    expect(imported).toBeGreaterThan(0);
    expect(await ledger()).toHaveProperty('[0]', ['Hotel', -3000, trips]);
    expect(await monzoApp.call.body('GET', `/pending?accountId=${id}`)).toEqual([]);
    expect(await holiday()).toMatchObject({ balance: 7000, bankBalance: 7000 });
  });

  it('aren’t taken off twice when settled by hand first', async () => {
    await pay({ name: 'Hotel', amount: '-30.00', pending: true });
    await sync();
    const { id } = await holiday();
    const [pending] = await monzoApp.call.body('GET', `/pending?accountId=${id}`);
    await monzoApp.call('POST', `/pending/${id}/${pending!.importId}/settle`);
    await sync();
    expect(await holiday()).toMatchObject({ balance: 7000, bankBalance: 7000 });
  });

  it('become the one typed in by hand, when there is one', async () => {
    const { id } = await holiday();
    const trips = await tripsCategory();
    await monzoApp.call('POST', '/transactions/by-hand', {
      accountId: id,
      date: '2026-12-14',
      payee: 'Train',
      amount: -2000,
      categoryId: trips,
      splits: [],
    });
    await pay({ name: 'Train Co', amount: '-20.00' });
    await sync();
    expect(await ledger()).toHaveProperty('[0]', ['Train', -2000, trips]);
    expect(await holiday()).toHaveProperty('balance', 8000);
  });

  it('are never taken for a move of the same amount, whichever comes first', async () => {
    await monzoApp.bank.movePot({ accountId: seeded.monzo, potId: 'pot_mock_holiday', amount: -1500, dedupeId: 'before' });
    await sync();
    await pay({ name: 'Museum', amount: '-15.00' });
    await sync();
    expect(await holiday()).toMatchObject({ balance: 7000, bankBalance: 7000 });
    await pay({ name: 'Gallery', amount: '-12.00' });
    await sync();
    await monzoApp.bank.movePot({ accountId: seeded.monzo, potId: 'pot_mock_holiday', amount: -1200, dedupeId: 'after' });
    await sync();
    expect(await holiday()).toMatchObject({ balance: 4600, bankBalance: 4600 });
    const ledgerResult = await ledger();
    expect(ledgerResult.filter((row) => row[2] === null).map(([payee]) => payee)).toEqual(expect.arrayContaining(['Museum', 'Gallery']));
  });

  it('from before the app had the pot are left in its starting balance', async () => {
    clock.paidAt = '2026-12-14T11:00:00Z';
    await pay({ name: 'Old Shop', amount: '-5.00' });
    await sync();
    const ledgerResult = await ledger();
    expect(ledgerResult.map(([payee]) => payee)).toEqual(['Transfer']);
  });

  it('are brought in before pots are synced, so the money isn’t put back', async () => {
    const trips = await tripsCategory();
    await monzoApp.call('POST', '/rules', { name: 'Trains', query: 'payee = "Train Co"', categoryId: trips });
    await monzoApp.call('PUT', `/budget/2026-12/categories/${trips}`, { amount: 10_000 });
    await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
    expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made', []);

    await pay({ name: 'Train Co', amount: '-20.00' });
    expect(await monzoApp.call.body('POST', '/pots/payments')).toEqual({ imported: 1 });
    expect(await monzoApp.call.body('GET', '/pots')).toHaveProperty('plan.transfers', []);
    at('2026-12-14T14:00:00Z');
    await pay({ name: 'Train Co', amount: '-10.00' });
    expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made', []);
    expect(await holiday()).toHaveProperty('balance', 7000);
  });

  it('wait for a sync that says where the bank keeps them', async () => {
    const database = databaseOf(monzoApp.repository);
    await database.execute(sql`delete from settings where key = 'potBankAccounts'`);
    await pay({ name: 'Train Co', amount: '-20.00' });
    expect(await monzoApp.call.body('POST', '/pots/payments')).toEqual({ imported: 0 });
    expect(await sync()).toHaveProperty('imported', 1);
  });

  it('go with the bank when the account is unlinked', async () => {
    await pay({ name: 'Hotel', amount: '-30.00', pending: true });
    await sync();
    const { id } = await holiday();
    await monzoApp.call('POST', `/accounts/${seeded.monzo}/unlink`);
    expect(await monzoApp.call.body('GET', `/pending?accountId=${id}`)).toEqual([]);
  });
});
