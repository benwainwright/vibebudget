import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { getCurrentMonth, hasText } from '@budget/core';
import { SIGNED_OUT_EVENT, tokenStore } from '#src/api/token-store.ts';
import { notices } from '#src/notify/notify.ts';
import { POT_NOTICE_ID } from '#src/pot-sync/schedule-pot-sync.ts';
import { account, emptyBudget, mockApi, renderApp, type ApiRequest } from './support/harness.tsx';

const month = getCurrentMonth();

describe('signing in', () => {
  it('shows an error for a wrong password, then signs in', async () => {
    mockApi({
      'POST /api/auth/login': ({ body }: ApiRequest<{ name: string; password: string }>) =>
        body.name === 'ben' && body.password === 'right'
          ? { token: 'new-token' }
          : { status: 401, body: { error: 'Wrong name or password' } },
      [`GET /api/budget/${month}`]: emptyBudget(month),
      'GET /api/accounts': [],
    });
    const { user } = renderApp('/budget', { signedIn: false });

    await user.type(screen.getByLabelText(/Name/), 'ben');
    await user.type(screen.getByLabelText(/Password/, { selector: 'input' }), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Wrong name or password')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/Password/, { selector: 'input' }));
    await user.type(screen.getByLabelText(/Password/, { selector: 'input' }), 'right');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('All money assigned')).toBeInTheDocument();
    expect(tokenStore.get()).toBe('new-token');
  });

  it('signs out from the header', async () => {
    mockApi({ [`GET /api/budget/${month}`]: emptyBudget(month), 'GET /api/accounts': [] });
    localStorage.setItem('budget.last.pots.all', '{}');
    localStorage.setItem('budget.lastAutoBudgetRun', 'r1');
    localStorage.setItem('budget.collapsedGroups', 'g1');
    const { user } = renderApp('/budget');
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
    expect(Object.keys(localStorage)).toEqual(['budget.collapsedGroups']);
  });

  it('shows the sign-in page when the session expires', async () => {
    mockApi({ [`GET /api/budget/${month}`]: emptyBudget(month), 'GET /api/accounts': [] });
    renderApp('/budget');
    await screen.findByText('All money assigned');
    dispatchEvent(new Event(SIGNED_OUT_EVENT));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});

const announce = (event: Event) => {
  act(() => {
    dispatchEvent(event);
  });
};

const elsewhere = (token: string | null, key: string | null = 'budget.token') => {
  if (hasText(token)) {
    tokenStore.set(token);
  } else {
    tokenStore.clear();
  }
  announce(new StorageEvent('storage', { key }));
};

describe('signing in or out in another tab', () => {
  it('follows it, showing only what whoever is now signed in may see', async () => {
    const api = mockApi({
      [`GET /api/budget/${month}`]: ({ headers }: ApiRequest) => ({
        ...emptyBudget(month),
        readyToAssign: headers.get('authorization') === 'Bearer sams' ? 4200 : 0,
      }),
      'GET /api/accounts': [],
    });
    renderApp('/budget');
    await screen.findByText('All money assigned');
    const asked = api.requests.length;
    announce(new StorageEvent('storage', { key: 'budget.cache' }));
    expect(api.requests).toHaveLength(asked);

    elsewhere('sams');
    await waitFor(() => {
      expect(screen.getByTestId('ready-to-assign')).toHaveTextContent('£42.00');
    });
    elsewhere(null, null);
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    elsewhere('bens');
    expect(await screen.findByText('All money assigned')).toBeInTheDocument();
  });
});

describe('a pot sync waiting when you sign out', () => {
  it.each(['by you', 'by the session ending', 'by someone else signing in in another tab'])('is stopped %s', async (how) => {
    mockApi({ [`GET /api/budget/${month}`]: emptyBudget(month), 'GET /api/accounts': [] });
    const { user } = renderApp('/budget');
    await screen.findByText('All money assigned');
    const hide = vi.spyOn(notices, 'hide');
    if (how === 'by you') {
      await user.click(screen.getByRole('button', { name: 'Sign out' }));
    } else if (how === 'by the session ending') {
      announce(new Event(SIGNED_OUT_EVENT));
    } else {
      announce(new StorageEvent('storage', { key: 'budget.token' }));
    }
    expect(hide).toHaveBeenCalledWith(POT_NOTICE_ID);
  });
});

const sidebar = () => document.querySelector('a[href="/transactions?accountId=acc-1"]') as HTMLElement;

describe('layout', () => {
  it('lists open accounts with balances and navigates between pages', async () => {
    mockApi({
      [`GET /api/budget/${month}`]: emptyBudget(month),
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Old', closed: true })],
      'GET /api/bank/status': { enabled: true },
      'GET /api/transactions': { items: [], nextCursor: null },
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/dashboard': {
        period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
        billsAtRisk: [],
        upcoming: [],
        toCategorise: [],
        recent: [],
      },
    });
    const { user } = renderApp('/nowhere');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Go to Home' }));
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(within(nav.parentElement as HTMLElement).getByText('£100.00')).toBeInTheDocument();
    expect(screen.queryByText('Old')).not.toBeInTheDocument();

    await user.click(nav.querySelector('a[href="/settings"]') as HTMLElement);
    await user.click(await screen.findByRole('link', { name: /^Accounts/ }));
    expect(await screen.findByRole('heading', { name: 'Accounts', level: 1 })).toBeInTheDocument();
    expect(sidebar()).not.toHaveAttribute('aria-current');
    await user.click(screen.getAllByRole('link', { name: /^Current/ })[0] as HTMLElement);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Current' })).toBeInTheDocument();
    });
    expect(sidebar()).toHaveAttribute('aria-current', 'page');
    await user.click(nav.querySelector('a[href="/budget"]') as HTMLElement);
    await waitFor(() => {
      expect(sidebar()).not.toHaveAttribute('aria-current');
    });
    await user.click(nav.querySelector('a[href="/transactions"]') as HTMLElement);
    await waitFor(() => {
      expect(sidebar()).toHaveAttribute('aria-current', 'page');
    });
  });
  it('says a budget month that isn’t one isn’t found', async () => {
    mockApi({});
    renderApp('/budget/2026-13');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('folds the navigation away on a phone, and closes it after you pick a page', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    mockApi({
      'GET /api/accounts': [
        account({
          bank: {
            status: 'linked',
            lastSyncedAt: null,
            accessExpiresAt: null,
          },
        }),
      ],
      'GET /api/bank/status': { enabled: true },
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/dashboard': {
        period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
        billsAtRisk: [],
        upcoming: [],
        toCategorise: [],
        recent: [],
      },
    });
    const { user } = renderApp('/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    const sider = nav.closest('.ant-layout-sider') as HTMLElement;
    expect(sider).toHaveClass('ant-layout-sider-collapsed');
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(sider).not.toHaveClass('ant-layout-sider-collapsed');
    await user.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(sider).toHaveClass('ant-layout-sider-collapsed');
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(nav.querySelector('a[href="/settings"]') as HTMLElement);
    await user.click(await screen.findByRole('link', { name: /^Accounts/ }));
    expect(await screen.findByRole('heading', { name: 'Accounts', level: 1 })).toBeInTheDocument();
    expect(sider).toHaveClass('ant-layout-sider-collapsed');
    const row = await screen.findByTestId('account-Current');
    expect(within(row).getByText('Not synced yet')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /^Sync/ })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Bank' })).not.toBeInTheDocument();
  });
});
