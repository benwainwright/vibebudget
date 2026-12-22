import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { account, emptyBudget, mockApi, onPhone, page, renderApp } from './harness.tsx';

const item = (key: string, payee: string) => ({
  key,
  importId: null,
  accountId: 'acc-1',
  date: '2026-12-10',
  payee,
  memo: '',
  amount: -1000,
});

function setup(extra: Record<string, unknown> = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  return mockApi({
    'GET /api/accounts': [account()],
    'GET /api/transactions': page([]),
    'GET /api/budget/2026-12': emptyBudget('2026-12'),
    'GET /api/dashboard': {
      period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
      billsAtRisk: [],
      billsDue: [],
      upcoming: [],
      toCategorise: [item('t1', 'Octopus'), item('t2', 'Tesco')],
      month: '2026-12',
    },
    'GET /api/settings/dashboard': { order: ['uncategorised'], hidden: [], categories: [] },
    ...extra,
  });
}

const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('editors that slide in over the page they were opened from', () => {
  it('keeps the home page under it, and closes back to it however many were gone through', async () => {
    setup();
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Categorise Octopus' }));
    const panel = await screen.findByRole('dialog', { name: 'Categorise Octopus' });
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Skip this one' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Categorise Tesco' })).getByRole('button', { name: 'Close' }));
    await closed();
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });

  it('goes back to the transactions it was opened from', async () => {
    setup();
    const { user } = renderApp('/transactions?q=payee%20%3D%20Tesco');
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }));
    const panel = await screen.findByRole('dialog', { name: 'Add a transaction' });
    expect(screen.getByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    await closed();
    expect(screen.getByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
  });

  it('closes to the home page when opened from its address', async () => {
    setup();
    const { user } = renderApp('/add');
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    await closed();
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });

  it('is a sidebar on a wide screen, and a sheet the width of the screen on a phone', async () => {
    setup();
    const { unmount } = renderApp('/add');
    expect((await screen.findByRole('dialog')).closest('.ant-drawer')).toHaveClass('ant-drawer-right');
    unmount();
    onPhone();
    renderApp('/add');
    expect((await screen.findByRole('dialog')).closest('.ant-drawer')).toHaveClass('ant-drawer-bottom');
  });

  it('says when it can’t be drawn, and still closes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // The shape of the home page's data before it listed each transaction.
    setup({ 'GET /api/dashboard': { period: {}, billsAtRisk: [], billsDue: [], upcoming: [], month: '2026-12' } });
    const { user } = renderApp('/categorise');
    const panel = await screen.findByRole('dialog', { name: 'Something went wrong' });
    expect(within(panel).getByText('This couldn’t be shown')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    await closed();
  });

  it('puts the cursor in the first field once it has slid in, not on the way', async () => {
    setup();
    const { user } = renderApp('/add');
    const amount = await screen.findByLabelText('Amount');
    await waitFor(() => expect(amount).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await waitFor(() => expect(screen.getByLabelText('Search categories')).toHaveFocus());
  });
});
