import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as notify from '#src/notify/notify.ts';
import {
  describeMoves,
  POT_NOTICE_ID,
  POT_SYNC_DELAY_MS,
  schedulePotSync,
  stopWaitingPotSync,
} from '#src/pot-sync/schedule-pot-sync.ts';
import { reportPotSync } from '#src/pot-sync/sync-pots.ts';
import { mockApi } from '#test/support/harness.tsx';

type Result = Parameters<typeof reportPotSync>[0];

const made = (potId: string, status: 'done' | 'failed') => ({
  potId,
  status,
  error: status === 'failed' ? 'refused' : null,
});

const plan = {
  overspent: [],
  pots: [
    { potId: 'bills', name: 'Bills' },
    { potId: 'fun', name: 'Fun' },
  ],
};

const result = (...moves: [string, 'done' | 'failed'][]) =>
  ({
    live: true,
    plan,
    made: moves.map(([potId, status]) => made(potId, status)),
  }) as unknown as Result;

const notification = { error: vi.fn(), success: vi.fn(), info: vi.fn(), destroy: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  notify.holdNotification(notification as unknown as Parameters<typeof notify.holdNotification>[0]);
});

afterEach(() => {
  vi.useRealTimers();
});

function said(answer: Result) {
  vi.clearAllMocks();
  reportPotSync(answer);
  return {
    errors: notification.error.mock.calls.flat(),
    successes: notification.success.mock.calls.flat(),
    notes: notification.info.mock.calls.flat(),
  };
}

describe('what a pot sync says', () => {
  it('counts the pots money was moved between', () => {
    expect(said(result(['bills', 'done']))).toEqual({
      errors: [],
      successes: [expect.objectContaining({ title: 'Moved money between 1 pot' })],
      notes: [],
    });
    expect(said(result(['bills', 'done'], ['fun', 'done'])).successes).toEqual([
      expect.objectContaining({ title: 'Moved money between 2 pots' }),
    ]);
    expect(said(result())).toEqual({ errors: [], successes: [], notes: [] });
  });

  it('names the pot it couldn’t move money for', () => {
    expect(said(result(['bills', 'done'], ['fun', 'failed']))).toEqual({
      errors: [expect.objectContaining({ description: 'Couldn’t move money for Fun: refused' })],
      successes: [],
      notes: [],
    });
    expect(said(result(['gone', 'failed'])).errors).toEqual([
      expect.objectContaining({ description: 'Couldn’t move money for a pot: refused' }),
    ]);
  });

  it('says what is overspent when that holds the moves up, unless moving money is off', () => {
    const held = {
      live: true,
      plan: { ...plan, overspent: ['Food', 'Fun'] },
      made: [],
    } as unknown as Result;
    expect(said(held).notes).toEqual([
      expect.objectContaining({
        title:
          'Pot moves are waiting: 2 categories are overspent. They carry on once that’s covered.',
      }),
    ]);
    expect(said({ ...held, live: false })).toEqual({ errors: [], successes: [], notes: [] });
  });

  it('says why it couldn’t be done at all', () => {
    expect(said({ error: 'offline' }).errors).toEqual([
      expect.objectContaining({ description: 'Couldn’t sync pots: offline' }),
    ]);
    expect(said({ live: true, busy: true, plan: null, made: [] }).notes).toHaveLength(1);
  });

  it('lists what goes in and out', () => {
    expect(
      describeMoves([
        { name: 'Bills', amount: 500 },
        { name: 'Fun', amount: -250 },
      ]),
    ).toBe('£5.00 into Bills, £2.50 out of Fun');
  });
});

describe('waiting to sort out the pots', () => {
  it('starts again with each change, and stops when told to', async () => {
    vi.useFakeTimers();
    const api = mockApi({
      'POST /api/pots/payments': { imported: 0 },
      'GET /api/pots': { settings: { enabled: false }, pots: [] },
    });
    const asked = () => api.sent('POST', '/api/pots/payments').length;
    const queryClient = new QueryClient();
    schedulePotSync(queryClient);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS - 1);
    schedulePotSync(queryClient);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS - 1);
    expect(asked()).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(asked()).toBe(1);
    schedulePotSync(queryClient);
    stopWaitingPotSync(queryClient);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS);
    expect(asked()).toBe(1);
    expect(notification.destroy).toHaveBeenLastCalledWith(POT_NOTICE_ID);
  });
});
