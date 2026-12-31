import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { sql } from 'drizzle-orm';
import { describe, expect, it, vi } from 'bun:test';
import { captureLog } from '#test/support/captured-log.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { balances, monzoApp, potBalances, setUpBudget } from '#test/support/pots-fixtures.ts';
import { databaseOf } from '#test/support/repository.ts';

const pottedBudget = async () => {
  const accountId = await linkMonzo(monzoApp);
  const { rent, holiday } = await setUpBudget();
  return { accountId, rent, holiday };
};

const plannedTransfers = async (accountId: string) => {
  const status = await monzoApp.call.body('GET', '/pots');
  expect(status.settings).toEqual({
    keepInAccount: 10_000,
    accountId,
    laterPotId: null,
    enabled: false,
    rolloverDays: 0,
    autoBudgetOnIncome: false,
    hiddenPotIds: [],
    potMinimums: {},
  });
  expect(status.accounts).toEqual([{ id: accountId, name: 'Monzo Current Account ••1234' }]);
  expect(status.pots.map((pot) => pot.name)).toEqual(['Holiday', 'Bills', 'Later']);
  expect(status.error).toBeNull();
  expect(status.plan!.transfers).toEqual([
    { potId: 'pot_mock_holiday', name: 'Holiday', amount: 10_000 },
    { potId: 'pot_mock_bills', name: 'Bills', amount: 50_000 },
  ]);

  expect(await monzoApp.call.body('PATCH', '/pots/settings', { laterPotId: 'pot_mock_later' })).toHaveProperty(
    'laterPotId',
    'pot_mock_later',
  );
  expect(await monzoApp.call.status('PATCH', '/pots/settings', { rolloverDays: 99 })).toBe(400);
};

const switchedOn = async () => {
  await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
  const moved = await monzoApp.call.body('POST', '/pots/sync');
  expect(moved.live).toBe(true);
  expect(moved.made.map((made) => [made.amount, made.status])).toEqual([
    [10_000, 'done'],
    [30_000, 'done'],
    [50_000, 'done'],
  ]);
  expect(moved.made[0]!.dedupeId).toBe('budget:2026-12-14:pot_mock_holiday:10000:20000');
  expect(await potBalances()).toEqual({ Holiday: 20_000, Bills: 50_000, Later: 30_000, 'Old pot': 0 });
};

describe('pots', () => {
  it('shows the transfers it would make, makes them once switched on, and stops at the first failure', async () => {
    const { accountId } = await pottedBudget();
    await plannedTransfers(accountId);
    const run = await monzoApp.call.body('POST', '/pots/sync');
    expect(run.live).toBe(false);
    expect(run.made).toEqual([]);
    expect(run.plan!.transfers.map((transfer) => transfer.amount)).toEqual([10_000, 30_000, 50_000]);
    expect(await potBalances()).toEqual({ Holiday: 10_000, Bills: 0, Later: 0, 'Old pot': 0 });
    await switchedOn();
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 3);
    expect(await balances()).toEqual({ main: 30_440, Holiday: 20_000, Bills: 50_000, Later: 30_000 });
    expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made', []);
    expect(await monzoApp.call.body('GET', '/history?show=pots')).toHaveProperty('entries.length', 3);
  });

  it('takes money out where the budget went down, and holds back what the account needs', async () => {
    const { accountId, rent, holiday } = await pottedBudget();
    expect(await monzoApp.call.body('PATCH', '/pots/settings', { laterPotId: 'pot_mock_later' })).toHaveProperty(
      'laterPotId',
      'pot_mock_later',
    );
    await monzoApp.call('POST', '/pots/sync');
    await switchedOn();
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 3);
    await monzoApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 40_000 });
    await monzoApp.call('PUT', `/budget/2026-12/categories/${holiday.id}`, { amount: 90_000 });
    const changed = await monzoApp.call.body('POST', '/pots/sync');
    expect(changed.made.map((made) => [made.amount, made.status])).toEqual([
      [-10_000, 'done'],
      [30_440, 'done'],
    ]);
    expect(changed.plan!.heldBack).toBe(39_560);
    expect(await monzoApp.bank.getMainBalance(accountId)).toBe(10_000);
  });

  it('stops at the first failure', async () => {
    const { accountId, rent, holiday } = await pottedBudget();
    expect(await monzoApp.call.body('PATCH', '/pots/settings', { laterPotId: 'pot_mock_later' })).toHaveProperty(
      'laterPotId',
      'pot_mock_later',
    );
    await switchedOn();
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 3);
    await monzoApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 40_000 });
    await monzoApp.call('PUT', `/budget/2026-12/categories/${holiday.id}`, { amount: 90_000 });
    await monzoApp.call('POST', '/pots/sync');
    await monzoApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 30_000 });
    await monzoApp.call('PUT', `/budget/2026-12/categories/${holiday.id}`, { amount: 100_000 });
    const refuse = vi.spyOn(monzoApp.bank, 'movePot').mockRejectedValueOnce(new Error('Monzo is down'));
    const refused = await monzoApp.call.body('POST', '/pots/sync');
    expect(refused.made.map((made) => [made.amount, made.status])).toEqual([[-10_000, 'failed']]);
    expect(refused.made[0]!.error).toBe('Monzo is down');
    refuse.mockRestore();
    const { entries } = await monzoApp.call.body('GET', '/history?show=pots');
    expect(entries[0]).toMatchObject({ kind: 'pot', amount: -10_000, error: 'Monzo is down' });
  });

  it('learns a pot’s minimum when Monzo won’t take it lower, and then only takes it down to that', async () => {
    await linkMonzo(monzoApp);
    const { holiday } = await setUpBudget();
    await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
    await monzoApp.call('POST', '/pots/sync');
    expect(await potBalances()).toHaveProperty('Holiday', 20_000);

    await monzoApp.monzoMock.request('/mock/pots/pot_mock_holiday/minimum', { method: 'POST', body: JSON.stringify({ minimum: '150' }) });
    await monzoApp.call('PUT', `/budget/2026-12/categories/${holiday.id}`, { amount: 5000 });
    let run = await monzoApp.call.body('POST', '/pots/sync');
    expect(run.made.map((made) => [made.amount, made.status])).toEqual([[-15_000, 'failed']]);
    expect(run.made[0]!.error).toBe(
      'Monzo wouldn’t let this money out of Holiday, so its minimum is now £200.00. Set it lower under Monzo pots if you know it.',
    );
    let status = await monzoApp.call.body('GET', '/pots');
    expect(status.settings.potMinimums).toEqual({ pot_mock_holiday: 20_000 });
    expect(status.plan!.pots.find((pot) => pot.potId === 'pot_mock_holiday')).toMatchObject({ keptByMinimum: 15_000 });
    expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made', []);

    await monzoApp.call('PATCH', '/pots/settings', { potMinimums: { pot_mock_holiday: 15_000 } });
    run = await monzoApp.call.body('POST', '/pots/sync');
    expect(run.made.map((made) => [made.amount, made.status])).toEqual([[-5000, 'done']]);
    expect(await potBalances()).toHaveProperty('Holiday', 15_000);
    status = await monzoApp.call.body('GET', '/pots');
    expect(status.plan!.pots.find((pot) => pot.potId === 'pot_mock_holiday')).toMatchObject({
      minimum: 15_000,
      keptByMinimum: 10_000,
    });
  });

  it('leaves a pot’s minimum alone when it’s money going in that Monzo refuses', async () => {
    await pottedBudget();
    await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
    vi.spyOn(monzoApp.bank, 'movePot').mockRejectedValueOnce(new Error('insufficient_funds'));
    const { made } = await monzoApp.call.body('POST', '/pots/sync');
    expect(made).toMatchObject([{ amount: 10_000, status: 'failed', error: 'insufficient_funds' }]);
    expect(await monzoApp.call.body('GET', '/pots')).toHaveProperty('settings.potMinimums', {});
  });

  it('runs one sync at a time, so two at once don’t both move the money', async () => {
    await linkMonzo(monzoApp);
    await setUpBudget();
    await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
    const [first, second] = await Promise.all([monzoApp.call('POST', '/pots/sync'), monzoApp.call('POST', '/pots/sync')]);
    expect([first.body.made.length, second.body.made.length].toSorted((one, other) => one - other)).toEqual([0, 2]);
    expect(await potBalances()).toMatchObject({ Holiday: 20_000, Bills: 50_000 });
    expect(await monzoApp.repository.settings.getSetting('potSyncLock')).toBeNull();
  });

  it('gives up while another sync holds the lock, but not one left behind by a run that died', async () => {
    await linkMonzo(monzoApp);
    await setUpBudget();
    await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
    const { POT_SYNC_LOCK } = await import('#src/pot-sync/pot-sync.ts');
    const wait = POT_SYNC_LOCK.waitMs;
    POT_SYNC_LOCK.waitMs = 0;
    try {
      expect(
        await monzoApp.repository.settings.claimLock({
          key: 'potSyncLock',
          token: 'other',
          now: '2026-12-14T00:00:00Z',
          until: '2999-01-01T00:00:00Z',
        }),
      ).toBe(true);
      expect(await monzoApp.call.body('POST', '/pots/sync')).toEqual({ live: true, busy: true, plan: null, made: [] });
      expect(await potBalances()).toMatchObject({ Bills: 0 });
      POT_SYNC_LOCK.waitMs = wait;
      const waited = monzoApp.call('POST', '/pots/sync');
      await new Promise((resolve) => setTimeout(resolve, 100));
      await monzoApp.repository.settings.releaseLock('potSyncLock', 'other');
      expect(await waited).toHaveProperty('body.made.length', 2);
      await monzoApp.repository.settings.setSetting('potSyncLock', { token: 'dead', until: '2000-01-01T00:00:00Z' });
      expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made', []);
      expect(await monzoApp.repository.settings.getSetting('potSyncLock')).toBeNull();
    } finally {
      POT_SYNC_LOCK.waitMs = wait;
    }
  });
});

describe('unlinking and deleting accounts', () => {
  it('makes a move again when it’s undone and then needed again the same day', async () => {
    await linkMonzo(monzoApp);
    const { holiday } = await setUpBudget();
    await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
    await monzoApp.call('POST', '/pots/sync');
    const assign = async (amount: number) => {
      await monzoApp.call('PUT', `/budget/2026-12/categories/${holiday.id}`, { amount });
      const { made: updatedMade } = await monzoApp.call.body('POST', '/pots/sync');
      return updatedMade.map((made) => made.dedupeId.split(':').slice(3).join(':'));
    };
    expect(await assign(25_000)).toEqual(['20000:25000']);
    expect(await assign(20_000)).toEqual(['25000:20000']);
    expect(await assign(25_000)).toEqual(['20000:25000#2']);
    expect(await potBalances()).toHaveProperty('Holiday', 25_000);
    expect(await assign(20_000)).toEqual(['25000:20000#2']);
    expect(await assign(25_000)).toEqual(['20000:25000#3']);
    expect(await potBalances()).toHaveProperty('Holiday', 25_000);

    const { settings } = await monzoApp.call.body('GET', '/pots');
    const pots = await monzoApp.bank.listPots(settings.accountId!);
    vi.spyOn(monzoApp.bank, 'listPots').mockResolvedValueOnce(
      pots.map((pot) => (pot.name === 'Holiday' ? { ...pot, balance: 20_000 } : pot)),
    );
    expect(await monzoApp.call.body('POST', '/pots/sync')).toHaveProperty('made[0].dedupeId', expect.stringMatching(/:20000:25000#3$/));
    expect(await potBalances()).toHaveProperty('Holiday', 25_000);
  });
});

const takeOutAtMonzo = (accountId: string, dedupeId: string) =>
  monzoApp.bank.movePot({ accountId, potId: 'pot_mock_holiday', amount: -10_000, dedupeId });

const agePotMoves = (minutes: number) =>
  databaseOf(monzoApp.repository).execute(sql`update pot_transfers set created_at = created_at - make_interval(mins => ${minutes})`);

const syncPots = async () => {
  const { made } = await monzoApp.call.body('POST', '/pots/sync');
  return made.map((move) => [move.dedupeId.split(':').slice(3).join(':'), move.status]);
};

const filledPot = async () => {
  const { accountId, holiday } = await pottedBudget();
  await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
  await monzoApp.call('POST', '/pots/sync');
  expect(await potBalances()).toHaveProperty('Holiday', 20_000);
  return { accountId, holiday };
};

describe('a move that’s needed again though the budget hasn’t changed', () => {
  it('is made again once the money has been taken out at Monzo since', async () => {
    const { accountId } = await filledPot();
    await takeOutAtMonzo(accountId, 'by-hand-1');
    await agePotMoves(6);
    expect(await syncPots()).toEqual([['10000:20000#2', 'done']]);
    expect(await potBalances()).toHaveProperty('Holiday', 20_000);
    await takeOutAtMonzo(accountId, 'by-hand-2');
    await agePotMoves(6);
    expect(await syncPots()).toEqual([['10000:20000#3', 'done']]);
    expect(await potBalances()).toHaveProperty('Holiday', 20_000);
  });

  it('is made again once a card payment has spent what it put in', async () => {
    const { holiday } = await filledPot();
    const accounts = await monzoApp.repository.accounts.listAccounts();
    const pot = accounts.find((account) => account.name === 'Holiday')!;
    await monzoApp.monzoMock.request('/mock/pots/pot_mock_holiday/payments', {
      method: 'POST',
      body: JSON.stringify({ amount: '-100.00', name: 'Airline' }),
    });
    await monzoApp.repository.imports.importSpending(pot.id, [
      { importId: 'airline', date: '2026-12-14', amount: -10_000, payee: 'Airline', memo: '', categoryId: holiday.id },
    ]);
    await monzoApp.call('PUT', `/budget/2026-12/categories/${holiday.id}`, { amount: 30_000 });
    await agePotMoves(6);
    expect(await syncPots()).toEqual([['10000:20000#2', 'done']]);
    expect(await potBalances()).toHaveProperty('Holiday', 20_000);
  });

  it('is taken for the one just made while that’s recent, however often it’s asked for', async () => {
    const { accountId } = await filledPot();
    await takeOutAtMonzo(accountId, 'stands-in-for-an-old-balance');
    await agePotMoves(4);
    expect(await syncPots()).toEqual([['10000:20000', 'done']]);
    expect(await potBalances()).toHaveProperty('Holiday', 10_000);
    await agePotMoves(2);
    expect(await syncPots()).toEqual([['10000:20000#3', 'done']]);
    expect(await potBalances()).toHaveProperty('Holiday', 20_000);
  });

  it('keeps its id when Monzo made it but never answered, even much later', async () => {
    const { accountId } = await filledPot();
    await takeOutAtMonzo(accountId, 'by-hand');
    await agePotMoves(60);
    const move = monzoApp.bank.movePot.bind(monzoApp.bank);
    const listPots = monzoApp.bank.listPots.bind(monzoApp.bank);
    const before = await listPots(accountId);
    vi.spyOn(monzoApp.bank, 'movePot').mockImplementationOnce(async (asked) => {
      await move(asked);
      throw new Error('timed out');
    });
    expect(await syncPots()).toEqual([['10000:20000#2', 'failed']]);
    await agePotMoves(60);
    vi.spyOn(monzoApp.bank, 'listPots').mockResolvedValueOnce(before);
    expect(await syncPots()).toEqual([['10000:20000#2', 'done']]);
    expect(await potBalances()).toHaveProperty('Holiday', 20_000);
  });

  it('isn’t called failed when only saving what it did fails', async () => {
    await pottedBudget();
    await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
    const record = vi.spyOn(monzoApp.repository.pots, 'recordPotTransfer').mockRejectedValueOnce(new Error('database is down'));
    const lines = captureLog('error');
    expect(await monzoApp.call.status('POST', '/pots/sync')).toBe(500);
    expect(record).toHaveBeenCalledOnce();
    record.mockRestore();
    expect(lines).toContainEqual<unknown>(expect.stringMatching(/^\[pots\] Moved money but couldn’t save that .*database is down/));
    expect(await potBalances()).toMatchObject({ Holiday: 20_000, Bills: 0 });
    expect(await monzoApp.call.body('GET', '/history?show=pots')).toHaveProperty('entries', []);
    expect(await syncPots()).toEqual([['0:50000', 'done']]);
  });
});

const bill = (name: string, isMoveListed = false) =>
  monzoApp.monzoMock.request('/mock/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ amount: '-15.00', name, potId: 'pot_mock_bills', listMove: isMoveListed }),
  });

describe('money moved in and out of pots', () => {
  it('shows money moved in and out of a pot as a transfer, in the account and in the pot', async () => {
    const accountId = await linkMonzo(monzoApp);
    await monzoApp.bank.movePot({ accountId, potId: 'pot_mock_holiday', amount: -2500, dedupeId: 'out' });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    const accounts = await monzoApp.call.body('GET', '/accounts');
    const holiday = accounts.find((account) => account.name === 'Holiday');
    const { items: moves } = await monzoApp.call.body('GET', `/transactions?accountId=${holiday!.id}`);
    expect(moves.map((move) => [move.amount, move.categoryId, move.transferAccountId])).toEqual([
      [-2500, TRANSFER_CATEGORY_ID, accountId],
      [10_000, TRANSFER_CATEGORY_ID, accountId],
    ]);
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
    const main = items.filter((item) => item.originalPayee === 'Holiday');
    expect(main.map((move) => [move.amount, move.transferAccountId])).toEqual([
      [2500, holiday!.id],
      [-10_000, holiday!.id],
    ]);
    expect(await balances()).toEqual({ main: 122_940, Holiday: 7500, Bills: 0, Later: 0 });
    const updatedAccounts = await monzoApp.call.body('GET', '/accounts');
    expect(updatedAccounts.find((account) => account.id === holiday!.id)).toMatchObject({
      balance: 7500,
      bankBalance: 7500,
    });
  });

  it('takes a bill paid from a pot out of the account, after moving the money there from the pot', async () => {
    const accountId = await linkMonzo(monzoApp);
    await bill('Water Co');
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 2);
    const { items: fromPot } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}&potId=pot_mock_bills`);
    expect(fromPot.map((item) => [item.payee, item.amount, item.categoryId])).toEqual<unknown>(
      expect.arrayContaining([
        ['Water Co', -1500, null],
        ['Transfer', 1500, TRANSFER_CATEGORY_ID],
      ]),
    );
    expect(fromPot).toHaveLength(2);
    expect(await monzoApp.call.body('GET', `/transactions?potId=pot_mock_holiday`)).toHaveProperty('items.length', 1);
    expect(await balances()).toEqual({ main: 120_440, Holiday: 10_000, Bills: -1500, Later: 0 });

    await bill('Gas Co', true);
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 2);
    expect(await monzoApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty('imported', 0);
    expect(await balances()).toEqual({ main: 120_440, Holiday: 10_000, Bills: -3000, Later: 0 });
    expect(await potBalances()).toMatchObject({ Bills: -3000 });
  });
});
