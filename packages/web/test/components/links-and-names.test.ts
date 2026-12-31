import { parseQuery } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { findPageAt } from '#src/components/features/frame/Layout/page-at.ts';
import { getActivityLink } from '#src/components/features/reports/ActivityPanel/Activity/activity-link.ts';
import { getPayeeName } from '#src/lib/payee-name.ts';
import { holdNotification, notifyError } from '#src/notify/notify.ts';
import { UnreachableError } from '#src/offline/unreachable-error.ts';

const RENT = { id: 'rent', name: 'Rent' };
const FUN = { id: 'fun', name: 'Fun' };
const NONE = { id: null, name: 'Uncategorised' };

const queryOf = (categories: (typeof RENT | typeof NONE)[]) =>
  new URL(getActivityLink({ from: '2026-12-01', to: '2026-12-31', categories }), location.origin).searchParams.get('q');

afterEach(() => {
  holdNotification(null as never);
});

describe('the transactions behind an amount', () => {
  it('open as a search for the same ones', () => {
    const several = String(queryOf([RENT, FUN, NONE]));
    expect(parseQuery(several).ok).toBe(true);
    const dates = 'and date >= 2026-12-01 and date <= 2026-12-31';
    expect(queryOf([RENT])).toBe(`category = Rent ${dates}`);
    expect(queryOf([RENT, FUN])).toBe(`category in [Rent, Fun] ${dates}`);
    expect(queryOf([NONE])).toBe(`category = none ${dates}`);
    expect(queryOf([RENT, NONE])).toBe(`(category = Rent or category = none) ${dates}`);
  });
});

describe('the page a place belongs to', () => {
  it('is Home for what’s coming up', () => {
    expect(findPageAt('/scheduled/coming-up')?.to).toBe('/');
    expect(findPageAt('/budget/2026-12')?.to).toBe('/budget');
    expect(findPageAt('/nowhere')).toBeUndefined();
  });
});

describe('a payee’s name', () => {
  it('says when there isn’t one', () => {
    expect([getPayeeName({ payee: 'Shop' }), getPayeeName({ payee: '' })]).toEqual(['Shop', 'No payee']);
  });
});

describe('an error', () => {
  it('is only news when there’s no connection', () => {
    const [info, error] = [vi.fn(), vi.fn()];
    holdNotification({ info, error } as never);
    notifyError(new UnreachableError());
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ title: 'You’re offline' }));
    notifyError(new Error('Broken'));
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ description: 'Broken' }));
  });
});
