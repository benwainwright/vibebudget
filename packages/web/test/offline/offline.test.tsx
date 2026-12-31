import { CHANGED_ELSEWHERE, getCurrentMonth } from '@budget/core';
import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { describeStatus } from '#src/offline/OfflineStatus/describe-status.ts';
import { keptChanges } from '#src/offline/kept-changes.ts';
import { base, submitButton } from '#test/support/hand-entry.tsx';
import { budget as budgetOf } from '#test/support/budget-page.tsx';
import { choose, mockApi, renderApp } from '#test/support/harness.tsx';
import { goOffline, kept } from '#test/support/offline.ts';

const month = getCurrentMonth();
const RENT = `/api/budget/${month}/categories/rent`;
const BUDGET = { [`GET /api/budget/${month}`]: () => ({ ...budgetOf(), month }), 'GET /api/accounts': [] };
const HEALTHY = { 'GET /api/health': { ok: true } };

const status = () => screen.getByRole('status', { name: 'Connection' });

const assignOffline = async (routes: Record<string, unknown> = {}) => {
  const api = mockApi({ ...BUDGET, ...routes });
  const { user } = renderApp('/budget');
  const field = await screen.findByLabelText('Assigned to Rent');
  act(goOffline);
  await user.clear(field);
  await user.type(field, '1200{Enter}');
  await waitFor(() => {
    expect(status()).toHaveTextContent('Offline · 1 to save');
  });
  return { api, user };
};

const comeBack = () => {
  act(() => {
    dispatchEvent(new Event('online'));
  });
};

describe('using the app offline', () => {
  it('says so, and how old the figures are', async () => {
    mockApi(BUDGET);
    renderApp('/budget');
    await screen.findByLabelText('Assigned to Rent');
    expect(status()).toBeEmptyDOMElement();
    act(goOffline);
    expect(status()).toHaveTextContent(/^Offline.*Figures from \d\d:\d\d$/);
  });

  it('keeps a change showing, and saves it once back online', async () => {
    const health = { isBack: false };
    const { api, user } = await assignOffline({
      'GET /api/health': () => (health.isBack ? { ok: true } : { status: 503, body: {} }),
      [`PUT ${RENT}`]: { ok: true },
    });
    expect(screen.getByLabelText('Assigned to Rent')).toHaveValue('1200.00');
    expect(api.sent('PUT', RENT)).toHaveLength(0);
    await user.click(within(status()).getByRole('button'));
    const panel = await screen.findByRole('dialog', { name: 'You’re offline' });
    expect(within(panel).getByRole('listitem')).toHaveTextContent(/^Assign £1,200.00 to Rent in .*Waiting to be saved · made \d\d:\d\d$/);
    health.isBack = true;
    await user.click(within(panel).getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(status()).toBeEmptyDOMElement();
    });
    expect(api.bodies('PUT', RENT)).toEqual([{ amount: 120_000, was: 100_000 }]);
    expect(await screen.findByText('Saved 1 change made while you were offline')).toBeInTheDocument();
  });

  it('turns off what needs a connection, and says why', async () => {
    mockApi(BUDGET);
    renderApp('/budget');
    await screen.findByLabelText('Assigned to Rent');
    act(goOffline);
    const button = screen.getByRole('button', { name: 'Auto budget' });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription('You’re offline, and this needs a connection');
    expect(status()).toHaveTextContent('Offline');
  });

  it('says when part of the page had never loaded', async () => {
    mockApi(BUDGET);
    goOffline();
    renderApp('/budget');
    expect(await screen.findByText(/^Part of this hadn’t loaded/)).toBeInTheDocument();
    expect(status()).toHaveTextContent('Waiting for a connection');
  });

  it('adds a transaction by hand, which shows at once', async () => {
    base({ [`GET /api/transactions`]: { items: [], nextCursor: null } });
    const { user } = renderApp('/add');
    await submitButton();
    await user.type(screen.getByLabelText('Amount'), '12.50');
    await user.type(screen.getByLabelText('Payee'), 'Pret');
    await choose({ user, container: document.body, label: 'Category', option: 'Groceries' });
    act(goOffline);
    await user.click(await submitButton());
    expect(await screen.findByText('Pret')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Add a transaction' })).not.toBeInTheDocument();
    });
    expect(keptChanges.all()).toMatchObject([{ body: { payee: 'Pret', amount: -1250 } }]);
  });
});

describe('a change that clashes', () => {
  const clash = { status: 409, body: { error: 'It was changed to £900.00 in the meantime', code: CHANGED_ELSEWHERE } };

  const openClash = async () => {
    const { api, user } = await assignOffline({
      ...HEALTHY,
      [`PUT ${RENT}`]: ({ body }: { body: { was?: number } }) => (body.was === undefined ? { ok: true } : clash),
    });
    comeBack();
    await waitFor(() => {
      expect(status()).toHaveTextContent('1 change not saved');
    });
    await user.click(within(status()).getByRole('button'));
    const panel = await screen.findByRole('dialog', { name: 'Changes made offline' });
    expect(panel).toHaveTextContent('It was changed to £900.00 in the meantime');
    return { api, user, panel };
  };

  it('can be saved over the other one', async () => {
    const { api, user, panel } = await openClash();
    await user.click(within(panel).getByRole('button', { name: 'Use mine' }));
    await waitFor(() => {
      expect(api.bodies('PUT', RENT)).toEqual([{ amount: 120_000, was: 100_000 }, { amount: 120_000 }]);
    });
    expect(await within(panel).findByText('Everything is saved.')).toBeInTheDocument();
  });

  it('can give way to the other one', async () => {
    const { api, user, panel } = await openClash();
    await user.click(within(panel).getByRole('button', { name: 'Keep the other' }));
    expect(await within(panel).findByText('Everything is saved.')).toBeInTheDocument();
    expect(api.sent('PUT', RENT)).toHaveLength(1);
  });
});

describe('a change that’s refused', () => {
  it('can be tried again or discarded', async () => {
    const api = mockApi({ ...BUDGET, ...HEALTHY, [`PUT ${RENT}`]: { ok: true } });
    const { user } = renderApp('/budget');
    await screen.findByLabelText('Assigned to Rent');
    const trouble = { message: 'That category no longer exists', isClash: false };
    act(() => {
      keptChanges.add([kept({ path: RENT, trouble }), kept({ id: 'k2', label: 'Add the group Bills', trouble })]);
    });
    await user.click(await screen.findByRole('button', { name: /2 changes not saved/ }));
    const panel = await screen.findByRole('dialog', { name: 'Changes made offline' });
    const [first, second] = within(panel)
      .getAllByRole('listitem')
      .map((item) => within(item));
    await user.click(second!.getByRole('button', { name: 'Discard' }));
    await user.click(first!.getByRole('button', { name: 'Try again' }));
    expect(await within(panel).findByText('Everything is saved.')).toBeInTheDocument();
    expect(api.bodies('PUT', RENT)).toEqual([{ amount: 5000 }]);
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Changes made offline' })).not.toBeInTheDocument();
    });
  });
});

describe('signing out with changes waiting', () => {
  it('asks first, as they’d be lost', async () => {
    const { user } = await assignOffline();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    const panel = await screen.findByRole('dialog', { name: 'Sign out and lose changes?' });
    expect(panel).toHaveTextContent('1 change made offline still to be saved. Signing out now loses it.');
    await user.click(within(panel).getByRole('button', { name: 'Cancel' }));
    expect(keptChanges.all()).toHaveLength(1);
    keptChanges.add([kept()]);
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText(/loses them\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lose them and sign out' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(keptChanges.all()).toEqual([]);
  });
});

describe('opening the home page with a change still to save', () => {
  it('asks for what it shows once the change is saved', async () => {
    keptChanges.add([kept()]);
    const api = mockApi({ ...BUDGET, ...HEALTHY, 'PUT /api/budget/2026-12/categories/food': { ok: true } });
    renderApp('/');
    await waitFor(() => {
      expect(keptChanges.all()).toEqual([]);
    });
    await waitFor(() => {
      expect(api.sent('GET', '/api/dashboard')).not.toEqual([]);
      expect(api.sent('GET', `/api/budget/${month}`)).not.toEqual([]);
    });
  });
});

describe('the words at the top', () => {
  const now = { isOnline: false, isSending: false, kept: [], figuresFrom: null };

  it('say what’s being saved', () => {
    expect(describeStatus({ ...now, isSending: true, kept: [kept(), kept({ id: 'k2' })] })).toEqual({
      title: 'Back online',
      detail: 'Saving 2 changes',
    });
  });

  it('give the day for figures from before today', () => {
    vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00') });
    expect(describeStatus({ ...now, figuresFrom: new Date('2026-12-24T09:05:00').getTime() })?.detail).toMatch(
      /^Figures from 24 Dec(?:,| at) 09:05$/,
    );
    vi.useRealTimers();
    expect(onlineManager.isOnline()).toBe(true);
  });
});
