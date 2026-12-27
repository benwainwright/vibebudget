import { cellsIn, findByTip } from '#test/support/finding.ts';
import { currentMonth } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { budget } from './support/budget-page.tsx';
import { account, mockApi, onPhone, renderApp } from './support/harness.tsx';

const month = currentMonth();

const setup = () =>
  mockApi({
    [`GET /api/budget/${month}`]: budget({ month }),
    'GET /api/accounts': [account()],
    'GET /api/payees': [
      { name: 'Tesco', count: 10, lastDate: '2026-12-10', renamedFrom: 0, tags: ['shop'] },
    ],
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a phone', () => {
  it('has the page’s name in the bar at the top, and signing out in the menu', async () => {
    onPhone();
    setup();
    const { user } = renderApp('/settings/payees');
    const bar = screen.getByRole('banner');
    expect(await within(bar).findByRole('heading', { name: 'Payees' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).queryByRole('heading', { name: 'Payees' }),
    ).not.toBeInTheDocument();
    expect(within(bar).queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('names the page in the bar where the page’s own heading is something else', async () => {
    onPhone();
    setup();
    renderApp('/budget');
    expect(await within(screen.getByRole('banner')).findByText('Budget')).toBeInTheDocument();
    expect(
      await within(screen.getByRole('main')).findByRole('button', { name: 'Next month' }),
    ).toBeInTheDocument();
  });

  it('has home, the budget, transactions and the forecast along the bottom', async () => {
    onPhone();
    setup();
    renderApp('/budget');
    const tabs = await screen.findByRole('navigation', { name: 'Tabs' });
    expect(within(tabs).getAllByRole('link')).toHaveLength(4);
    for (const name of ['Home', 'Budget', 'Transactions', 'Forecast']) {
      expect(within(tabs).getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('leaves the add button out of settings', async () => {
    onPhone();
    setup();
    const { user } = renderApp('/budget');
    expect(await screen.findByRole('link', { name: 'Add transaction' })).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Settings',
        hidden: true,
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Add transaction' })).not.toBeInTheDocument();
    });
  });

  it('puts each payee’s tags under its name', async () => {
    onPhone();
    setup();
    renderApp('/settings/payees');
    const row = await screen.findByTestId('payee-Tesco');
    expect(cellsIn(row)).toHaveLength(3);
    expect(screen.getByRole('columnheader', { name: 'Payee and tags' })).toBeInTheDocument();
    expect(within(row).getByLabelText('Tags for Tesco', { selector: 'input' })).toBeInTheDocument();
  });
});

it('shows the handles and pencils of the budget’s categories when asked', async () => {
  setup();
  const { user } = renderApp('/budget');
  const button = await findByTip(document.body, 'Move and edit categories');
  const table = screen.getByRole('table');
  expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(table).toHaveAttribute('data-arranging', 'false');
  await user.click(button);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(table).toHaveAttribute('data-arranging', 'true');
});
