import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import type { MonzoClient } from '#src/monzo/client.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { MonzoProvider } from '#src/monzo/provider.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { accounts, at, clock, monzoApp, payment, seeded, sync } from '#test/support/pot-payments-fixtures.ts';
import { databaseOf } from '#test/support/repository.ts';
import { wrapTransactions } from '#test/support/wrap-monzo.ts';

interface Item {
  id: string;
  accountId: string;
  payee: string;
  amount: number;
  categoryId: string | null;
}

const post = (path: string, body: unknown = {}) =>
  monzoApp.monzoMock.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

interface PotPayment {
  name: string;
  amount: string;
  pending?: boolean;
  scheme?: string;
}

async function pay({ name, amount, pending = false, scheme }: PotPayment) {
  expect(await post(`/mock/pots/pot_mock_holiday/payments`, { name, amount, pending, scheme })).toHaveProperty('status', 201);
}

const payInterest = () => pay({ name: 'Interest', amount: '5.05', scheme: 'pot-savings' });

const buildBill = (id: string, amount: number) => payment(id, { scheme: 'bacs', created: '2026-12-14T12:30:00Z', amount });

const holiday = async () => {
  const accountsResult = await accounts();
  return accountsResult.find((candidate) => Boolean(candidate.pot) && candidate.name === 'Holiday')!;
};

const ledger = async () => {
  const { id } = await holiday();
  const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${id}`);
  return (items as Item[]).map((item) => [item.payee, item.amount, item.categoryId]);
};

async function waitingInPot() {
  const { id } = await holiday();
  const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${id}`);
  return items.find((item) => item.pending === true);
}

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

describe('pot payments', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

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
      expect(await sync()).toHaveProperty('imported', 1);
      const hotel = await waitingInPot();
      expect(hotel).toMatchObject({ payee: 'Hotel', amount: -3000 });
      expect(await holiday()).toMatchObject({ balance: 7000, bankBalance: 7000 });

      await monzoApp.call('PATCH', `/transactions/${hotel!.id}`, { categoryId: trips });
      await post('/mock/settle');
      await sync();
      expect(await ledger()).toHaveProperty('[0]', ['Hotel', -3000, trips]);
      expect(await waitingInPot()).toBeUndefined();
      expect(await holiday()).toMatchObject({ balance: 7000, bankBalance: 7000 });
    });

    it('aren’t taken off twice when settled by hand first', async () => {
      await pay({ name: 'Hotel', amount: '-30.00', pending: true });
      await sync();
      const hotel = await waitingInPot();
      await monzoApp.call('POST', `/transactions/${hotel!.id}/settle`);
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
      expect(ledgerResult.filter((row) => row[2] === null).map(([payee]) => payee)).toEqual<unknown>(
        expect.arrayContaining(['Museum', 'Gallery']),
      );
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

    it('stay, as settled, when the account is unlinked', async () => {
      await pay({ name: 'Hotel', amount: '-30.00', pending: true });
      await sync();
      await monzoApp.call('POST', `/accounts/${seeded.monzo}/unlink`);
      expect(await waitingInPot()).toBeUndefined();
      expect(await ledger()).toHaveProperty('[0]', ['Hotel', -3000, null]);
    });
  });
});

describe('money only a pot’s own account lists', () => {
  beforeEach(onTheClock);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is ready to assign when it’s interest, once, whatever the rules say', async () => {
    const trips = await tripsCategory();
    await monzoApp.call('POST', '/rules', { name: 'Interest', query: 'payee ^ "Interest"', categoryId: trips });
    const before = await monzoApp.call.body('GET', '/budget/2026-12');
    await payInterest();
    expect(await sync()).toHaveProperty('imported', 1);
    expect(await ledger()).toContainEqual(['Interest', 505, INCOME_CATEGORY_ID]);
    expect(await holiday()).toMatchObject({ balance: 10_505, bankBalance: 10_505 });
    const after = await monzoApp.call.body('GET', '/budget/2026-12');
    expect(after.readyToAssign - before.readyToAssign).toBe(505);
    expect(await sync()).toHaveProperty('imported', 0);
  });

  it('comes in before pots are synced, when it’s money in', async () => {
    await payInterest();
    expect(await monzoApp.call.body('POST', '/pots/payments')).toEqual({ imported: 1 });
  });

  it('needs a category when it went out, once a sync shows it isn’t a bill', async () => {
    await pay({ name: 'Fee', amount: '-3.00', scheme: 'bacs' });
    expect(await monzoApp.call.body('POST', '/pots/payments')).toEqual({ imported: 0 });
    expect(await sync()).toHaveProperty('imported', 1);
    expect(await ledger()).toContainEqual(['Fee', -300, null]);
    expect(await holiday()).toMatchObject({ balance: 9700, bankBalance: 9700 });
  });

  it('is left out when the pot’s money already counts as spent', async () => {
    const group = await monzoApp.call.body('POST', '/groups', { name: 'Saving' });
    const { id: categoryId } = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Saving' });
    const { id } = await holiday();
    expect(await monzoApp.call.status('PUT', `/accounts/${id}/spent-on`, { categoryId })).toBe(200);
    await payInterest();
    expect(await sync()).toHaveProperty('imported', 0);
  });
});

describe('a bill both accounts list', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is counted once, and one of a different amount as well', async () => {
    wrapTransactions(async (ask, asked) =>
      asked.accountId.includes('holiday') ? [buildBill('same', -1200), buildBill('dearer', -1300)] : ask(asked),
    );
    await post('/mock/transactions', { name: 'Water Co', amount: '-12.00', potId: 'pot_mock_holiday' });
    await sync();
    const rows = await ledger();
    expect(rows.filter(([, amount]) => amount === -1200)).toHaveLength(1);
    expect(rows).toContainEqual(['DEARER', -1300, null]);
    await sync();
    expect(await ledger()).toEqual(rows);
  });
});

describe('pot payments refused', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('when Monzo doesn’t play along', () => {
    it('syncs without a pot’s payments when Monzo refuses them, still linked', async () => {
      wrapTransactions((ask, asked) =>
        asked.accountId.startsWith('acc_pot_')
          ? Promise.reject(new MonzoError(403, '{"code":"forbidden.verification_required"}'))
          : ask(asked),
      );
      const info = captureLog();
      expect(await sync()).toHaveProperty('imported', 0);
      expect(info).toContainEqual<unknown>(expect.stringContaining('forbidden.verification_required'));
      const accounts = await monzoApp.call.body('GET', '/accounts');
      expect(accounts.find((item) => item.id === seeded.monzo)!.bank!.status).toBe('linked');
    });

    it('passes on other failures, and has nothing to bring in without an account for pots', async () => {
      vi.spyOn(MonzoProvider.prototype, 'findPotPayments').mockRejectedValue(new Error('offline'));
      expect(await monzoApp.call.status('POST', '/pots/payments')).toBe(500);
      await monzoApp.call('DELETE', `/accounts/${seeded.monzo}`);
      expect(await monzoApp.call.body('POST', '/pots/payments')).toEqual({ imported: 0 });
    });

    it('takes everything but moves from the account behind a pot, telling card payments apart, stuck ones too', async () => {
      const client = {
        listTransactions: () =>
          Promise.resolve([
            payment('paid', {}),
            payment('waiting', { settled: '' }),
            payment('stuck', { settled: '', created: '2026-11-20T09:00:00Z' }),
            payment('declined', { decline_reason: 'OTHER' }),
            payment('check', { settled: '', amount: 0 }),
            payment('move', { scheme: 'uk_retail_pot' }),
            payment('unknown', { scheme: undefined }),
            payment('interest', { scheme: 'pot-savings', amount: 505 }),
            payment('refused', { scheme: 'bacs', decline_reason: 'OTHER' }),
            payment('unsettled', { scheme: 'bacs', settled: '' }),
          ]),
      } as unknown as MonzoClient;
      const tokens = {
        load: () => Promise.resolve({ accessToken: 'a', refreshToken: 'r', expiresAt: Infinity, userId: 'u' }),
        save: () => Promise.resolve(),
        renewInTurn: <Value>(_linkId: string, renew: () => Promise<Value>) => renew(),
      };
      const provider = new MonzoProvider({ client, tokens, now: () => Date.parse('2026-12-14T12:00:00Z') });
      const read = await provider.findPotPayments({
        pot: { id: 'pot_1', potAccountId: 'acc_1' },
        since: '2026-11-01T00:00:00Z',
        linkId: 'link',
      });
      expect(read?.settled.map(({ importId, potId, unsettled }) => [importId, potId, unsettled])).toEqual([
        ['paid', 'pot_1', undefined],
        ['stuck', 'pot_1', true],
      ]);
      expect(read?.pending.map(({ importId }) => importId)).toEqual(['waiting']);
      expect(read?.others.map(({ importId, potId, categoryId }) => [importId, potId, categoryId])).toEqual([
        ['unknown', 'pot_1', undefined],
        ['interest', 'pot_1', INCOME_CATEGORY_ID],
      ]);

      const offline = { listTransactions: () => Promise.reject(new Error('offline')) } as unknown as MonzoClient;
      await expect(
        new MonzoProvider({ client: offline, tokens }).findPotPayments({
          pot: { id: 'pot_1', potAccountId: 'acc_1' },
          since: '2026-11-01T00:00:00Z',
          linkId: 'link',
        }),
      ).rejects.toThrow('offline');
    });
  });
});
