import { describe, it, vi, expect, afterEach } from 'vitest';
import { wrapTransactions } from '../test/wrap-monzo.ts';
import type { MonzoClient } from '../monzo/client.ts';
import { MonzoError } from '../monzo/monzo-error.ts';
import { captureLog } from '../test/captured-log.ts';
import { MonzoProvider } from '../monzo/provider.ts';
import { monzoApp, seeded, sync, payment } from '../test/pot-payments-fixtures.ts';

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
      load: () => Promise.resolve({ accessToken: 'a', refreshToken: 'r', expiresAt: Infinity, userId: 'u' }),
      save: () => Promise.resolve(),
    };
    const provider = new MonzoProvider({ client, tokens, now: () => Date.parse('2026-12-14T12:00:00Z') });
    const read = await provider.potPayments({ pot: { id: 'pot_1', potAccountId: 'acc_1' }, since: '2026-11-01T00:00:00Z', linkId: 'link' });
    expect(read?.settled.map(({ importId, potId }) => [importId, potId])).toEqual([
      ['paid', 'pot_1'],
      ['stuck', 'pot_1'],
    ]);
    expect(read?.pending.map(({ importId }) => importId)).toEqual(['waiting']);

    const offline = { transactions: () => Promise.reject(new Error('offline')) } as unknown as MonzoClient;
    await expect(
      new MonzoProvider({ client: offline, tokens }).potPayments({
        pot: { id: 'pot_1', potAccountId: 'acc_1' },
        since: '2026-11-01T00:00:00Z',
        linkId: 'link',
      }),
    ).rejects.toThrow('offline');
  });
});
