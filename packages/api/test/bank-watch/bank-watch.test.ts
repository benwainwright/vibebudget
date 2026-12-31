import { hasText } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { BankWatch } from '#src/bank-watch/bank-watch.ts';
import { answerQuietMinute } from '#src/bank-watch/quiet-minute.ts';
import { createMemoryStore } from '#src/bank-watch/store.ts';
import { MonzoClient } from '#src/monzo/client.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { MINUTE } from '#test/support/quick-sync-fixtures.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const request = (authorization?: string) =>
  new Request('http://localhost/api/cron/quick-sync', { headers: hasText(authorization) ? { authorization } : {} });

describe('what the bank held at the last sync', () => {
  const client = new MonzoClient({ clientId: 'id', clientSecret: 'secret', apiUrl: undefined, authUrl: undefined });

  const accounts = [{ externalId: 'acc_1', accessToken: 'token-1' }];

  beforeEach(() => {
    vi.spyOn(client, 'getBalance').mockResolvedValue(1000 as never);
    vi.spyOn(client, 'listPots').mockResolvedValue([]);
  });

  it('is shared by every copy of the app, and can only be read with its secret', async () => {
    const store = createMemoryStore();
    const first = new BankWatch({ store, secret: 'secret', client });
    await first.remember({ personId: 'owner', seen: await first.look(accounts), waitMs: MINUTE });
    expect(await new BankWatch({ store, secret: 'secret', client }).findDue()).toBeNull();
    expect((await new BankWatch({ store, secret: 'another', client }).findDue())?.('owner')).toBe('nothing to compare with');
    expect(await store.get()).not.toContain('token-1');
  });

  it('is asked for again by the app when Monzo refuses, but not when it fails', async () => {
    const watch = new BankWatch({ store: createMemoryStore(), secret: 'secret', client });
    await watch.remember({ personId: 'owner', seen: await watch.look(accounts), waitMs: MINUTE });
    for (const [status, why] of [
      [401, 'access ran out'],
      [403, 'access ran out'],
      [500, null],
    ] as const) {
      vi.spyOn(client, 'getBalance').mockRejectedValueOnce(new MonzoError(status, '{}'));
      expect((await watch.findDue())?.('owner') ?? null).toBe(why);
    }
  });

  it('leaves out pots that are gone', async () => {
    const watch = new BankWatch({ store: createMemoryStore(), secret: 'secret', client });
    const before = await watch.look(accounts);
    const gone = { id: 'pot_1', name: 'Old pot', balance: 0, currency: 'GBP', deleted: true };
    vi.spyOn(client, 'listPots').mockResolvedValue([gone]);
    expect(await watch.look(accounts)).toEqual(before);
    vi.spyOn(client, 'listPots').mockResolvedValue([{ ...gone, deleted: false }]);
    expect(await watch.look(accounts)).not.toEqual(before);
  });

  it('brings someone’s sync forward to half an hour early when another person’s is due', async () => {
    const clock = { now: 0 };
    const watch = new BankWatch({ store: createMemoryStore(), secret: 'secret', client, now: () => clock.now });
    const seen = await watch.look(accounts);
    await watch.remember({ personId: 'due', seen, waitMs: MINUTE });
    await watch.remember({ personId: 'waiting', seen, waitMs: 60 * MINUTE });
    clock.now = 30 * MINUTE - 1;
    expect((await watch.findDue())?.('waiting')).toBeNull();
    clock.now = 30 * MINUTE;
    expect((await watch.findDue())?.('waiting')).toBe('soon due, along with someone else');
  });

  it('is only used for the minute’s request, with the cron secret', async () => {
    const watch = new BankWatch({ store: createMemoryStore(), secret: 'secret', client });
    await watch.remember({ personId: 'owner', seen: await watch.look(accounts), waitMs: MINUTE });
    const quietMinuteResult = await answerQuietMinute({ request: request('Bearer cron'), cronSecret: 'cron', watch });
    expect(await quietMinuteResult?.json()).toEqual({ results: [] });
    expect(await answerQuietMinute({ request: request(), cronSecret: 'cron', watch })).toBeNull();
    expect(await answerQuietMinute({ request: request('Bearer cron'), cronSecret: undefined, watch })).toBeNull();
    expect(await answerQuietMinute({ request: request('Bearer cron'), cronSecret: 'cron', watch: null })).toBeNull();
  });
});
