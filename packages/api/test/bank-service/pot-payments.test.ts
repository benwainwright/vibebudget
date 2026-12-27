import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MonzoClient } from '#src/monzo/client.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { MonzoProvider } from '#src/monzo/provider.ts';
import { captureLog } from '#test/support/captured-log.ts';
import {
  accounts,
  at,
  clock,
  monzoApp,
  payment,
  seeded,
  sync,
} from '#test/support/pot-payments-fixtures.ts';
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
  monzoApp.monzoMock.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

async function pay({
  name,
  amount,
  pending = false,
}: {
  name: string;
  amount: string;
  pending?: boolean;
}) {
  expect(
    await post(`/mock/pots/pot_mock_holiday/payments`, { name, amount, pending }),
  ).toHaveProperty('status', 201);
}

const holiday = async () => {
  const accountsResult = await accounts();
  return accountsResult.find(
    (candidate) => Boolean(candidate.pot) && candidate.name === 'Holiday',
  )!;
};

const ledger = async () => {
  const { id } = await holiday();
  const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${id}`);
  return (items as Item[]).map((item) => [item.payee, item.amount, item.categoryId]);
};

async function tripsCategory() {
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Trips' });
  const made = await monzoApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Trips',
  });
  await monzoApp.call('PATCH', `/categories/${made.id}`, { potId: 'pot_mock_holiday' });
  return made.id;
}

function onTheClock() {
  wrapTransactions(async (ask, asked) => {
    if (!asked.accountId.startsWith('acc_pot_')) {
      return ask(asked);
    }
    const listed = await ask({ ...asked, since: '2026-12-01T00:00:00Z' });
    return listed
      .map((payment) => ({ ...payment, created: clock.paidAt }))
      .filter((payment) => payment.created >= asked.since);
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
      await monzoApp.call('POST', '/rules', {
        name: 'Trains',
        query: 'payee = "Train Co"',
        categoryId: trips,
      });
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

      await monzoApp.call('PUT', `/pending/${id}/${pending!.importId}`, {
        categoryId: trips,
        transferAccountId: null,
      });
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
      await monzoApp.bank.movePot({
        accountId: seeded.monzo,
        potId: 'pot_mock_holiday',
        amount: -1500,
        dedupeId: 'before',
      });
      await sync();
      await pay({ name: 'Museum', amount: '-15.00' });
      await sync();
      expect(await holiday()).toMatchObject({ balance: 7000, bankBalance: 7000 });
      await pay({ name: 'Gallery', amount: '-12.00' });
      await sync();
      await monzoApp.bank.movePot({
        accountId: seeded.monzo,
        potId: 'pot_mock_holiday',
        amount: -1200,
        dedupeId: 'after',
      });
      await sync();
      expect(await holiday()).toMatchObject({ balance: 4600, bankBalance: 4600 });
      const ledgerResult = await ledger();
      expect(ledgerResult.filter((row) => row[2] === null).map(([payee]) => payee)).toEqual(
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
      await monzoApp.call('POST', '/rules', {
        name: 'Trains',
        query: 'payee = "Train Co"',
        categoryId: trips,
      });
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
      expect(info).toContainEqual(expect.stringContaining('forbidden.verification_required'));
      const accounts = await monzoApp.call.body('GET', '/accounts');
      expect(accounts.find((item) => item.id === seeded.monzo)!.bank!.status).toBe('linked');
    });

    it('passes on other failures, and has nothing to bring in without an account for pots', async () => {
      vi.spyOn(MonzoProvider.prototype, 'potPayments').mockRejectedValue(new Error('offline'));
      expect(await monzoApp.call.status('POST', '/pots/payments')).toBe(500);
      await monzoApp.call('DELETE', `/accounts/${seeded.monzo}`);
      expect(await monzoApp.call.body('POST', '/pots/payments')).toEqual({ imported: 0 });
    });

    it('takes only card payments from the account behind a pot, stuck ones too', async () => {
      const client = {
        transactions: () =>
          Promise.resolve([
            payment('paid', {}),
            payment('waiting', { settled: '' }),
            payment('stuck', { settled: '', created: '2026-11-20T09:00:00Z' }),
            payment('declined', { decline_reason: 'OTHER' }),
            payment('check', { settled: '', amount: 0 }),
            payment('move', { scheme: 'uk_retail_pot' }),
            payment('unknown', { scheme: undefined }),
          ]),
      } as unknown as MonzoClient;
      const tokens = {
        load: () =>
          Promise.resolve({
            accessToken: 'a',
            refreshToken: 'r',
            expiresAt: Infinity,
            userId: 'u',
          }),
        save: () => Promise.resolve(),
      };
      const provider = new MonzoProvider({
        client,
        tokens,
        now: () => Date.parse('2026-12-14T12:00:00Z'),
      });
      const read = await provider.potPayments({
        pot: { id: 'pot_1', potAccountId: 'acc_1' },
        since: '2026-11-01T00:00:00Z',
        linkId: 'link',
      });
      expect(read?.settled.map(({ importId, potId }) => [importId, potId])).toEqual([
        ['paid', 'pot_1'],
        ['stuck', 'pot_1'],
      ]);
      expect(read?.pending.map(({ importId }) => importId)).toEqual(['waiting']);

      const offline = {
        transactions: () => Promise.reject(new Error('offline')),
      } as unknown as MonzoClient;
      await expect(
        new MonzoProvider({ client: offline, tokens }).potPayments({
          pot: { id: 'pot_1', potAccountId: 'acc_1' },
          since: '2026-11-01T00:00:00Z',
          linkId: 'link',
        }),
      ).rejects.toThrow('offline');
    });
  });
});
