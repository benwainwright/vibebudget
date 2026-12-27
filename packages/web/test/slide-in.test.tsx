import { hasText } from '@budget/core';
import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import {
  account,
  emptyBudget,
  mockApi,
  onPhone,
  page,
  renderApp,
  transaction,
} from './support/harness.tsx';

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
    'GET /api/categories': { groups: [], categories: [] },
    'GET /api/budget/2026-12': emptyBudget('2026-12'),
    'GET /api/dashboard': {
      period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
      billsAtRisk: [],
      billsDue: [],
      upcoming: [],
      toCategorise: [item('t1', 'Octopus'), item('t2', 'Tesco')],
      recent: [transaction({ id: 't1', payee: 'Octopus' })],
      month: '2026-12',
    },
    'GET /api/settings/dashboard': { order: ['uncategorised'], hidden: [], categories: [] },
    ...extra,
  });
}

const closed = () =>
  waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const panel = (isOpen: boolean, about: string | null) => (
  <SlideIn open={isOpen} title={about ?? 'Nothing'} onClose={() => undefined}>
    {hasText(about) && <p>All about {about}</p>}
  </SlideIn>
);

describe('editors that slide in over the page they were opened from', () => {
  it('keeps the home page under it, and closes back to it however many were gone through', async () => {
    setup();
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Choose category for Octopus' }));
    const panel = await screen.findByRole('dialog', { name: 'Categorise Octopus' });
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Skip this one' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Categorise Tesco' })).getByRole('button', {
        name: 'Close',
      }),
    );
    await closed();
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });

  it('goes back to the transactions it was opened from', async () => {
    setup();
    const { user } = renderApp('/transactions?q=payee%20%3D%20Tesco');
    const button = await screen.findByRole('button', { name: 'Add transaction' });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    await user.click(button);
    const panel = await screen.findByRole('dialog', { name: 'Add transaction' });
    expect(screen.getByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    await closed();
    expect(screen.getByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
  });

  it('closes to the home page when opened from its address', async () => {
    setup();
    const { user } = renderApp('/add');
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }),
    );
    await closed();
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });

  it('is a sidebar on a wide screen, and a sheet the width of the screen on a phone', async () => {
    setup();
    const { unmount } = renderApp('/add');
    const sidebar = await screen.findByRole('dialog');
    expect(sidebar.closest('.ant-drawer')).toHaveClass('ant-drawer-right');
    unmount();
    onPhone();
    renderApp('/add');
    const sheet = await screen.findByRole('dialog');
    expect(sheet.closest('.ant-drawer')).toHaveClass('ant-drawer-bottom');
  });

  it('asks before a reset in a panel only as tall as its words on a phone', async () => {
    onPhone();
    setup();
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: 'Reset' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Reset assigned' }));
    const panel = await screen.findByRole('dialog', { name: /^Reset assigned/ });
    const drawer = panel.closest('.ant-drawer') as HTMLElement;
    expect(drawer).toHaveClass('ant-drawer-bottom');
    expect(drawer.querySelector('.ant-drawer-content-wrapper')).toHaveStyle({ height: 'auto' });
    await user.click(within(panel).getByRole('button', { name: 'Cancel' }));
    await closed();
  });

  it('keeps showing what it was about while it slides away, but takes no more presses', () => {
    const { rerender } = render(panel(true, 'Rent'));
    rerender(panel(false, null));
    expect(screen.getByText('Rent')).toBeInTheDocument();
    expect(screen.getByText('All about Rent')).toBeInTheDocument();
    expect(document.querySelector('.ant-drawer-section')).toHaveStyle({ pointerEvents: 'none' });
    rerender(panel(true, 'Food'));
    expect(screen.getByText('All about Food')).toBeInTheDocument();
  });

  it('says when it can’t be drawn, and still closes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setup({
      'GET /api/dashboard': {
        period: {},
        billsAtRisk: [],
        billsDue: [],
        upcoming: [],
        month: '2026-12',
      },
    });
    const { user } = renderApp('/categorise');
    const panel = await screen.findByRole('dialog', { name: 'Something went wrong' });
    expect(within(panel).getByText('This couldn’t be shown')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    await closed();
  });

  it('puts the cursor in the first field once it has slid in, not on the way', async () => {
    onPhone();
    setup();
    const { user } = renderApp('/add');
    const amount = await screen.findByLabelText('Amount');
    await waitFor(() => {
      expect(amount).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Search categories')).toHaveFocus();
    });
  });
});
