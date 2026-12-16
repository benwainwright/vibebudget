import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { currentMonth } from '@budget/core';
import { SIGNED_OUT_EVENT, tokenStore } from '../src/api.ts';
import { account, emptyBudget, mockApi, renderApp, type ApiRequest } from './harness.tsx';

const month = currentMonth();

describe('signing in', () => {
  it('shows an error for a wrong password, then signs in', async () => {
    mockApi({
      'POST /api/auth/login': ({ body }: ApiRequest) =>
        body.password === 'right' ? { token: 'new-token' } : { status: 401, body: { error: 'Wrong password' } },
      [`GET /api/budget/${month}`]: emptyBudget(month),
      'GET /api/accounts': [],
    });
    const { user } = renderApp('/budget', { signedIn: false });

    await user.type(screen.getByLabelText(/Password/, { selector: 'input' }), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Wrong password')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/Password/, { selector: 'input' }));
    await user.type(screen.getByLabelText(/Password/, { selector: 'input' }), 'right');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('All money assigned')).toBeInTheDocument();
    expect(tokenStore.get()).toBe('new-token');
  });

  it('signs out from the header', async () => {
    mockApi({ [`GET /api/budget/${month}`]: emptyBudget(month), 'GET /api/accounts': [] });
    const { user } = renderApp('/budget');
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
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
        uncategorised: 0,
        uncategorisedPending: 0,
      },
    });
    const { user } = renderApp('/nowhere');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    // Somewhere that isn't a page goes home.
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(within(nav.parentElement as HTMLElement).getByText('£100.00')).toBeInTheDocument();
    expect(screen.queryByText('Old')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('Toggle navigation'));
    await user.click(nav.querySelector('a[href="/accounts"]') as HTMLElement);
    expect(await screen.findByRole('heading', { name: 'Accounts' })).toBeInTheDocument();
    const sidebar = () => document.querySelector('a[href="/transactions?accountId=acc-1"]') as HTMLElement;
    expect(sidebar()).not.toHaveAttribute('data-active');
    await user.click(screen.getAllByRole('link', { name: /^Current/ })[0] as HTMLElement);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Current' })).toBeInTheDocument());
    // Only the account being shown is highlighted, not every account.
    expect(sidebar()).toHaveAttribute('data-active');
    await user.click(nav.querySelector('a[href="/transactions"]') as HTMLElement);
    await waitFor(() => expect(sidebar()).not.toHaveAttribute('data-active'));
  });
});
