import { afterEach, describe, expect, it, vi } from 'vitest';
import { isKeptForLater, wasKeptForLater } from '#src/offline/keep-for-later.ts';
import { keptChanges } from '#src/offline/kept-changes.ts';
import { NotSentError } from '#src/offline/not-sent-error.ts';
import { kept, signInAs } from '#test/support/offline.ts';

const unsent = (id: string | null = 'k1') =>
  new NotSentError({
    changes: [{ id, method: 'POST', path: '/api/groups', body: { name: 'Bills' } }],
    wasTried: false,
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('changes kept on the device', () => {
  it('are kept for each person apart, and outlast signing out by itself', () => {
    signInAs('ben');
    keptChanges.add([kept()]);
    signInAs('sam');
    expect(keptChanges.all()).toEqual([]);
    signInAs('ben');
    expect(keptChanges.all()).toMatchObject([{ id: 'k1' }]);
    keptChanges.forget();
    expect(Object.keys(localStorage)).toEqual(['budget.token']);
  });

  it('tell whoever follows them, in this tab or another', () => {
    const listener = vi.fn();
    const stop = keptChanges.subscribe(listener);
    keptChanges.add([kept()]);
    dispatchEvent(new StorageEvent('storage'));
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    keptChanges.forget();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('are the same list until one changes', () => {
    keptChanges.add([kept(), kept({ id: 'k2' })]);
    expect(keptChanges.all()).toBe(keptChanges.all());
    keptChanges.change('k2', { trouble: { message: 'No', isClash: false } });
    expect(keptChanges.waiting().map(({ id }) => id)).toEqual(['k1']);
    keptChanges.remove(['k1']);
    expect(keptChanges.all().map(({ id }) => id)).toEqual(['k2']);
  });

  it('are ignored when they can’t be read', () => {
    localStorage.setItem('budget.kept.', 'broken');
    expect(keptChanges.all()).toEqual([]);
  });

  it('follow what was added offline once it has its real id', () => {
    keptChanges.add([
      kept({ path: '/api/transactions/optimistic-1', body: { ids: ['optimistic-1'] } }),
    ]);
    keptChanges.rename('optimistic-1', undefined);
    keptChanges.rename(undefined, 't9');
    expect(keptChanges.all()[0]?.path).toBe('/api/transactions/optimistic-1');
    keptChanges.rename('optimistic-1', 't9');
    expect(keptChanges.all()).toMatchObject([
      { path: '/api/transactions/t9', body: { ids: ['t9'] } },
    ]);
  });
});

describe('keeping a change for later', () => {
  it('keeps it with what it’s called', () => {
    const error = unsent();
    expect(wasKeptForLater(error, { label: 'Add Bills', was: 4000 })).toBe(true);
    expect(isKeptForLater(error)).toBe(true);
    expect(keptChanges.all()).toMatchObject([
      { id: 'k1', path: '/api/groups', label: 'Add Bills', was: 4000, tries: 0 },
    ]);
  });

  it('leaves out what can’t wait', () => {
    expect(wasKeptForLater(unsent(), undefined)).toBe(false);
    expect(wasKeptForLater(unsent(null), { label: 'Add Bills' })).toBe(false);
    expect(wasKeptForLater(new Error('Refused'), { label: 'Add Bills' })).toBe(false);
    expect(isKeptForLater(new Error('Refused'))).toBe(false);
    expect(isKeptForLater(null)).toBe(false);
    expect(keptChanges.all()).toEqual([]);
  });

  it('says so when the device has no room', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    const error = unsent();
    expect(wasKeptForLater(error, { label: 'Add Bills' })).toBe(false);
    expect(isKeptForLater(error)).toBe(false);
  });
});
