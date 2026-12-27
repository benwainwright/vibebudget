import { inTextOrder, hasText } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoBudgeter } from '#src/auto-budget/auto-budgeter.ts';
import type { AutoBudgetRun } from '#src/auto-budget/types.ts';
import { POT_SYNC_LOCK, PotSync } from '#src/pot-sync/pot-sync.ts';
import { NOW } from '#test/support/now.ts';
import { queryOf } from '#test/support/query-of.ts';
import { link, monzoApp, seeded, send } from '#test/support/webhooks-fixtures.ts';

const assign = (categoryId: string, amount: number) =>
  monzoApp.call('PUT', `/budget/2026-12/categories/${categoryId}`, { amount });

const pots = async () => {
  const { pots } = await monzoApp.call.body('GET', '/pots');
  return Object.fromEntries(pots.map((pot) => [pot.name, pot.balance]));
};

describe('Monzo webhooks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('paying from the wrong pot', () => {
    let accountId: string;
    let ids: Record<'junk' | 'rent' | 'loose', string>;
    const pay = ({
      id,
      amount,
      data = {},
    }: {
      id: string;
      amount: number;
      data?: Record<string, unknown>;
    }) =>
      send({
        type: 'transaction.created',
        data: {
          account_id: 'acc_mock_monzo',
          id,
          amount,
          created: '2026-12-14T09:00:00Z',
          description: 'KEBAB',
          settled: '',
          ...data,
        },
      });
    const settled = { settled: '2026-12-14T09:00:00Z' };

    beforeEach(async () => {
      accountId = await link();
      const { id: groupId } = await monzoApp.call.body('POST', '/groups', { name: 'All' });
      const category = async (name: string, potId?: string) => {
        const { id } = await monzoApp.call.body('POST', '/categories', { groupId, name });
        if (hasText(potId)) {
          await monzoApp.call('PATCH', `/categories/${id}`, { potId });
        }
        return id;
      };
      ids = {
        junk: await category('Junk food', 'pot_mock_holiday'),
        rent: await category('Rent', 'pot_mock_bills'),
        loose: await category('Loose'),
      };
      for (const [word, categoryId] of [
        ['kebab', ids.junk],
        ['landlady', ids.rent],
        ['loose', ids.loose],
      ] as const) {
        await monzoApp.call('POST', '/rules', {
          name: word,
          query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: word }]),
          categoryId,
        });
      }
      await assign(ids.junk, 10_000);
      await assign(ids.rent, 5000);
      await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
      await monzoApp.call('POST', '/pots/sync');
    });

    it('starts with each pot holding what its category has', async () => {
      expect(await pots()).toMatchObject({ Holiday: 10_000, Bills: 5000 });
    });

    const repaidOnce = async () => {
      const main = await monzoApp.bank.mainBalance(accountId);
      expect(await pay({ id: 'tx_1', amount: -500 })).toHaveProperty('status', 200);
      expect(await pots()).toMatchObject({ Holiday: 9500, Bills: 5000 });
      expect(await monzoApp.bank.mainBalance(accountId)).toBe(main + 500);
      expect(seeded.logs).toContainEqual(
        expect.stringMatching(
          /^\[pots\] Repaid a payment from its pot .*"amount":-500,"status":"done"/,
        ),
      );

      await pay({ id: 'tx_1', amount: -500 });
      expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made', []);
    };

    it('takes the money out of the category’s pot while the payment is still pending, once', async () => {
      await repaidOnce();
      await pay({ id: 'tx_1', amount: -500, data: settled });
      expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made', []);
      expect(await pots()).toMatchObject({ Holiday: 9500, Bills: 5000 });

      await pay({ id: 'tx_2', amount: -500, data: settled });
      expect(await pots()).toMatchObject({ Holiday: 9000 });
      await assign(ids.junk, 10_500);
      await monzoApp.call('POST', '/pots/sync');
      expect(await pots()).toMatchObject({ Holiday: 9500 });
      await pay({ id: 'tx_3', amount: -500 });
      expect(await pots()).toMatchObject({ Holiday: 9000 });
      await assign(ids.junk, 11_000);
      await monzoApp.call('POST', '/pots/sync');
      await pay({ id: 'tx_4', amount: -500 });
      expect(await pots()).toMatchObject({ Holiday: 9000 });
    });

    it('leaves other moves waiting to be confirmed, and pays back the pot that paid', async () => {
      await assign(ids.rent, 4000);
      await pay({ id: 'tx_1', amount: -500 });
      expect(await pots()).toMatchObject({ Holiday: 9500, Bills: 5000 });
      await assign(ids.rent, 5000);

      await monzoApp.bank.movePot({
        accountId,
        potId: 'pot_mock_bills',
        amount: -700,
        dedupeId: 'paid-from-bills',
      });
      await pay({
        id: 'tx_2',
        amount: -700,
        data: { ...settled, metadata: { pot_id: 'pot_mock_bills' } },
      });
      expect(await pots()).toMatchObject({ Holiday: 8800, Bills: 5000 });
      const move = vi.spyOn(monzoApp.bank, 'movePot');
      await pay({
        id: 'tx_3',
        amount: -300,
        data: { ...settled, description: 'LANDLADY', metadata: { pot_id: 'pot_mock_bills' } },
      });
      expect(move).not.toHaveBeenCalled();
    });

    it('moves nothing when it’s off, or for money in, no category, or a category without a pot', async () => {
      const move = vi.spyOn(monzoApp.bank, 'movePot');
      await pay({ id: 'tx_in', amount: 500, data: settled });
      await pay({ id: 'tx_unknown', amount: -500, data: { description: 'WHO KNOWS' } });
      await pay({ id: 'tx_loose', amount: -500, data: { description: 'LOOSE' } });
      await monzoApp.call('PATCH', '/pots/settings', { enabled: false });
      await pay({ id: 'tx_off', amount: -500 });
      expect(move).not.toHaveBeenCalled();
    });

    const repaid = (importId: string, potId: string | null = null) => {
      const potSync = new PotSync({
        repository: monzoApp.repository,
        bank: monzoApp.bank,
        now: () => NOW,
      });
      return potSync.repay({ accountId, importId, potId });
    };

    it('waits until nothing is overspent, then pays the money back with the next sync', async () => {
      await assign(ids.loose, 200);
      await pay({ id: 'tx_over', amount: -500, data: { description: 'LOOSE' } });
      await pay({ id: 'tx_1', amount: -500 });
      expect(await pots()).toMatchObject({ Holiday: 10_000, Bills: 5000 });
      expect(seeded.logs).toContainEqual(
        expect.stringMatching(/^\[pots\] Didn’t repay a payment yet: a category is overspent/),
      );

      await assign(ids.loose, 500);
      await monzoApp.call('POST', '/pots/sync');
      expect(await pots()).toMatchObject({ Holiday: 9500, Bills: 5000 });
    });

    it('takes nothing out of a pot to cover the payment that overspends its category', async () => {
      await pay({ id: 'tx_1', amount: -10_500 });
      expect(await pots()).toMatchObject({ Holiday: 10_000, Bills: 5000 });
      expect(await monzoApp.call.body('POST', '/pots/sync')).toMatchObject({
        plan: { overspent: ['Junk food'], transfers: [] },
        made: [],
      });
    });

    it('has nothing to say about a payment with nothing to pay back', async () => {
      await pay({ id: 'tx_unknown', amount: -500, data: { description: 'WHO KNOWS' } });
      await pay({ id: 'tx_loose', amount: -500, data: { description: 'LOOSE' } });
      await pay({ id: 'tx_junk', amount: -500 });
      expect(await repaid('tx_unknown')).toBeNull();
      expect(await repaid('tx_loose')).toBeNull();
      expect(await repaid('tx_junk', 'pot_mock_holiday')).toBeNull();
      expect(await repaid('tx_junk')).toMatchObject({ live: true, made: [] });
      await monzoApp.call('PATCH', '/pots/settings', { enabled: false });
      expect(await repaid('tx_junk')).toBeNull();
    });

    it('leaves money waiting to go into a pot that didn’t pay, and names the payment in the move', async () => {
      await assign(ids.rent, 6000);
      const bringIn = vi.spyOn(monzoApp.bank, 'syncPotPayments');
      await pay({ id: 'tx_1', amount: -500 });
      expect(bringIn).toHaveBeenCalledWith(accountId);
      expect(await pots()).toMatchObject({ Holiday: 9500, Bills: 5000 });
      const [latest] = await monzoApp.repository.pots.donePotMoves('pot_mock_holiday', '');
      expect(latest).toMatch(/:tx_1$/);
    });

    it('counts a pending payment paired with a split typed in by its parts', async () => {
      const typed = await monzoApp.call('POST', '/transactions/by-hand', {
        accountId,
        date: '2026-12-14',
        amount: -900,
        payee: 'Kebab',
        categoryId: null,
        splits: [
          { categoryId: ids.junk, amount: -600 },
          { categoryId: ids.rent, amount: -300 },
        ],
      });
      expect(typed.status).toBe(201);
      await pay({ id: 'tx_split', amount: -900 });
      expect(await pots()).toMatchObject({ Holiday: 9400, Bills: 4700 });
      expect(await monzoApp.repository.pending.spentCategories(accountId, 'tx_split')).toEqual([
        ids.junk,
        ids.rent,
      ]);
      await pay({ id: 'tx_split', amount: -900, data: settled });
      const spentCategoriesResult = await monzoApp.repository.pending.spentCategories(
        accountId,
        'tx_split',
      );
      expect(spentCategoriesResult.toSorted(inTextOrder)).toEqual(
        [ids.junk, ids.rent].toSorted(inTextOrder),
      );
      expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made', []);
    });

    it('still records the payment when the money can’t be moved, and tries again when it settles', async () => {
      const read = vi
        .spyOn(monzoApp.bank, 'pots')
        .mockRejectedValueOnce(new Error('Monzo is down'));
      expect(await pay({ id: 'tx_1', amount: -500 })).toHaveProperty('status', 200);
      expect(seeded.logs).toContainEqual(
        expect.stringMatching(/^\[pots\] Couldn’t repay a payment from its pot .*Monzo is down/),
      );
      read.mockRestore();
      expect(await pots()).toMatchObject({ Holiday: 10_000 });

      await pay({ id: 'tx_1', amount: -500, data: settled });
      expect(await pots()).toMatchObject({ Holiday: 9500 });
    });

    it('gives up when another sync is still moving money', async () => {
      const wait = POT_SYNC_LOCK.waitMs;
      POT_SYNC_LOCK.waitMs = 0;
      try {
        await monzoApp.repository.settings.claimLock({
          key: 'potSyncLock',
          token: 'other',
          now: NOW.toISOString(),
          until: new Date(NOW.getTime() + 60_000).toISOString(),
        });
        await pay({ id: 'tx_1', amount: -500 });
        expect(seeded.logs).toContainEqual(
          expect.stringMatching(
            /^\[pots\] Didn’t repay a payment: another pot sync was still going/,
          ),
        );
        expect(await pots()).toMatchObject({ Holiday: 10_000 });
      } finally {
        POT_SYNC_LOCK.waitMs = wait;
      }
    });

    it('leaves it to auto budget when that ran, as it brings every pot into line', async () => {
      await monzoApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
      const repay = vi.spyOn(PotSync.prototype, 'repay');
      vi.spyOn(AutoBudgeter.prototype, 'afterSync').mockResolvedValueOnce({
        id: 'run',
      } as AutoBudgetRun);
      await pay({ id: 'tx_1', amount: -500, data: settled });
      expect(repay).not.toHaveBeenCalled();
    });
  });
});
