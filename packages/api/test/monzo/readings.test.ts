import { afterEach, describe, expect, it, vi } from 'bun:test';
import { ReconnectRequiredError } from '#src/errors.ts';
import { getAccountName, toTransaction } from '#src/monzo/mapping.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { MonzoProvider } from '#src/monzo/provider.ts';
import type { MonzoAccount } from '#src/monzo/types.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { mockMonzo } from '#test/support/mock-monzo.ts';
import { memoryStore, now, tokens, tx } from '#test/support/monzo-fixtures.ts';
import { NOW } from '#test/support/now.ts';
import { perTest } from '#test/support/per-test.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const held = perTest(() => {
  const { client } = mockMonzo();
  const store = memoryStore({ link: tokens() });
  return { client, store, provider: new MonzoProvider({ client, tokens: store, now }) };
});

const inSeconds = (seconds: number) => new Date(NOW.getTime() + seconds * 1000).toISOString();

const refreshes = () =>
  vi.spyOn(held.client, 'refresh').mockResolvedValue({ access_token: 'fresh', refresh_token: 'r2', expires_in: 3600, user_id: 'u' });

const balanceWith = async (expiresInMs: number) => {
  held.store.data.set('link', tokens({ expiresAt: NOW.getTime() + expiresInMs }));
  const balance = vi.spyOn(held.client, 'getBalance').mockResolvedValue({ balance: 1, currency: 'GBP' });
  await held.provider.getMainBalance('acc', 'link');
  return balance.mock.calls.map(([token]) => token);
};

describe('access to Monzo', () => {
  it('is renewed from a minute before it ends', async () => {
    refreshes();
    expect(await balanceWith(60_000)).toEqual(['fresh']);
  });

  it('isn’t renewed more than a minute before', async () => {
    refreshes();
    expect(await balanceWith(61_000)).toEqual(['access']);
  });

  it('is kept once renewed', async () => {
    const refresh = refreshes();
    await balanceWith(0);
    await held.provider.getMainBalance('acc', 'link');
    expect(refresh).toHaveBeenCalledOnce();
  });

  it.each([400, 401])('has to be given again when renewing answers %i', async (status) => {
    held.store.data.set('link', tokens({ expiresAt: 0 }));
    vi.spyOn(held.client, 'refresh').mockRejectedValue(new MonzoError(status, '{}'));
    await expect(held.provider.getMainBalance('acc', 'link')).rejects.toBeInstanceOf(ReconnectRequiredError);
  });
});

describe('what Monzo says', () => {
  it('counts money that settles later in the balance only when it’s coming in', async () => {
    vi.spyOn(held.client, 'getBalance').mockResolvedValue({ balance: 1000, currency: 'GBP' });
    vi.spyOn(held.client, 'listTransactions').mockResolvedValue([
      tx({ id: 'in-later', amount: 200, settled: inSeconds(3600) }),
      tx({ id: 'out-later', amount: -50, settled: inSeconds(3600) }),
      tx({ id: 'in-now', amount: 7, settled: inSeconds(-1) }),
    ]);
    expect(await held.provider.read({ accountId: 'acc', dateFrom: undefined, linkId: 'link' })).toHaveProperty('balance', 1200);
  });

  it('leaves out deleted pots, and warns when no others are listed', async () => {
    const pots = vi.spyOn(held.client, 'listPots');
    const lines = captureLog('warn');
    const pot = { name: 'Bills', balance: 5, currency: 'GBP', deleted: false };
    pots.mockResolvedValue([
      { ...pot, id: 'kept' },
      { ...pot, id: 'gone', deleted: true },
    ] as Awaited<ReturnType<typeof held.client.listPots>>);
    expect(await held.provider.listPots('acc', 'link')).toEqual([{ id: 'kept', name: 'Bills', balance: 5 }]);
    expect(lines).toEqual([]);
    pots.mockResolvedValue([{ ...pot, id: 'gone', deleted: true }] as Awaited<ReturnType<typeof held.client.listPots>>);
    expect(await held.provider.listPots('acc', 'link')).toEqual([]);
    expect(lines).toEqual(['[pots] Monzo listed no pots in use {"accountId":"acc","listed":1,"deleted":1}']);
  });

  it('logs what it left out of a pot’s own payments', async () => {
    vi.spyOn(held.client, 'listTransactions').mockResolvedValue([
      tx({ id: 'card', scheme: 'mastercard' }),
      tx({ id: 'transfer', scheme: 'uk_retail_pot', amount: 300 }),
      tx({ id: 'interest', scheme: 'pot-savings', amount: 505 }),
      tx({ id: 'unlabelled', scheme: undefined, amount: -20 }),
    ]);
    const lines = captureLog();
    const paid = await held.provider.findPotPayments({ pot: { id: 'pot', potAccountId: 'acc' }, since: '2026-12-01', linkId: 'link' });
    expect(paid!.settled.map(({ importId }) => importId)).toEqual(['card']);
    expect(lines).toEqual([
      '[sync] Read a pot’s own payments {"pot":"pot","since":"2026-12-01","cardPayments":1,"moves":1,"others":[{"scheme":"pot-savings","amount":505},{"scheme":null,"amount":-20}]}',
    ]);
  });

  it('names an account by the last four digits of its number', () => {
    const account: MonzoAccount = { id: 'acc', description: '', created: '2020-01-01T00:00:00Z' };
    expect(getAccountName({ ...account, account_number: '12345678' })).toBe('Monzo Current Account ••5678');
    expect(getAccountName(account)).toBe('Monzo Current Account');
  });

  it('gives a payment the pot it came from, if any, and a pot’s own account only for moves', () => {
    const none = toTransaction(tx({ metadata: { pot_id: '', pot_account_id: 'acc_pot' } }));
    expect(none).not.toHaveProperty('potId');
    expect(none).not.toHaveProperty('potAccountId');
    const bill = toTransaction(tx({ metadata: { pot_id: 'pot', pot_account_id: 'acc_pot' } }));
    expect(bill).toHaveProperty('potId', 'pot');
    expect(bill).not.toHaveProperty('potAccountId');
    const move = tx({ scheme: 'uk_retail_pot', metadata: { pot_id: 'pot' } });
    expect(toTransaction(move)).not.toHaveProperty('potAccountId');
    expect(toTransaction({ ...move, metadata: { pot_id: 'pot', pot_account_id: 'acc_pot' } })).toMatchObject({
      potId: 'pot',
      potTransfer: true,
      potAccountId: 'acc_pot',
    });
  });
});
