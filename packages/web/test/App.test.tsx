import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { currentMonth } from '@budget/core';
import { SIGNED_OUT_EVENT, tokenStore } from '../src/api.ts';
import { account, emptyBudget, mockApi, renderApp, type ApiRequest } from './harness.tsx';

const month = currentMonth();

describe('signing in', () => {
  it('shows an error for a wrong password, then signs in', async () => {
    mockApi({
      'POST /api/auth/login': ({ body }: ApiRequest) =>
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
    localStorage.setItem('budget.cache', '{}');
    localStorage.setItem('budget.last.pots.all', '{}');
    localStorage.setItem('budget.lastAutoBudgetRun', 'r1');
    localStorage.setItem('budget.collapsedGroups', 'g1');
    const { user } = renderApp('/budget');
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
    // Nothing is left for whoever signs in next, but how the page looks is this device's.
    expect(Object.keys(localStorage)).toEqual(['budget.collapsedGroups']);
  });

  it('shows the sign-in page when the session expires', async () => {
    mockApi({ [`GET /api/budget/${month}`]: emptyBudget(month), 'GET /api/accounts': [] });
    renderApp('/budget');
    await screen.findByText('All money assigned');
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});

describe('layout', () => {
  it('lists open accounts with balances and navigates between pages', async () => {
    mockApi({
      [`GET /api/budget/${month}`]: emptyBudget(month),
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Old', closed: true })],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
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
    // Somewhere that isn't a page goes home.
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(within(nav.parentElement as HTMLElement).getByText('£100.00')).toBeInTheDocument();
    expect(screen.queryByText('Old')).not.toBeInTheDocument();

    await user.click(nav.querySelector('a[href="/accounts"]') as HTMLElement);
    expect(await screen.findByRole('heading', { name: 'Accounts' })).toBeInTheDocument();
    const sidebar = () => document.querySelector('a[href="/transactions?accountId=acc-1"]') as HTMLElement;
    expect(sidebar()).not.toHaveAttribute('aria-current');
    await user.click(screen.getAllByRole('link', { name: /^Current/ })[0] as HTMLElement);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Current' })).toBeInTheDocument());
    // Only the account being shown is highlighted, not every account.
    expect(sidebar()).toHaveAttribute('aria-current', 'page');
    await user.click(nav.querySelector('a[href="/budget"]') as HTMLElement);
    await waitFor(() => expect(sidebar()).not.toHaveAttribute('aria-current'));
    // Transactions opens on the first account.
    await user.click(nav.querySelector('a[href="/transactions"]') as HTMLElement);
    await waitFor(() => expect(sidebar()).toHaveAttribute('aria-current', 'page'));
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
            provider: 'enablebanking',
            status: 'linked',
            institutionId: 'MOCK',
            institutionName: 'Mock Bank',
            lastSyncedAt: null,
            accessExpiresAt: null,
          },
        }),
      ],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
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
    // Pressing the page behind the menu closes it.
    await user.click(screen.getByTestId('nav-backdrop'));
    expect(sider).toHaveClass('ant-layout-sider-collapsed');
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(nav.querySelector('a[href="/accounts"]') as HTMLElement);
    expect(await screen.findByRole('heading', { name: 'Accounts' })).toBeInTheDocument();
    expect(sider).toHaveClass('ant-layout-sider-collapsed');
    // The bank and the sync button fold into the account's row.
    const row = await screen.findByTestId('account-Current');
    expect(within(row).getByText('Mock Bank')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Sync' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Bank' })).not.toBeInTheDocument();
  });
});
