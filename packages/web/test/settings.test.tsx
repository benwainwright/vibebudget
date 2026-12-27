import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp } from './support/harness.tsx';

const api = () =>
  mockApi({
    'GET /api/accounts': [],
    'GET /api/categories': { groups: [], categories: [] },
    'GET /api/me': {
      id: 'u1',
      name: 'Sam',
      isAdmin: false,
      createdAt: '2026-12-25T09:00:00.000Z',
      ownMonzoClient: true,
    },
    'GET /api/bank/status': { enabled: true },
    'GET /api/rules': [],
    'GET /api/recurring': [],
    'GET /api/payees': [
      { name: 'Tesco', count: 1, lastDate: '2026-12-01', tags: [], renamedFrom: 0 },
      { name: 'Bakery', count: 1, lastDate: '2026-12-01', tags: [], renamedFrom: 0 },
    ],
  });

const PAGES = [
  'Accounts',
  'Scheduled',
  'Rules',
  'Payees',
  'Monzo pots',
  'Auto budget',
  'Notifications',
  'Import and export',
  'Access from other programs',
  'Your account',
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('settings', () => {
  it('lists its pages, each with links to the others', async () => {
    api();
    const { user } = renderApp('/');
    const menu = await screen.findByRole('navigation', { name: 'Main' });
    await user.click(within(menu).getByRole('link', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    const list = screen.getByRole('navigation', { name: 'Settings' });
    expect(within(list).getAllByRole('link')).toHaveLength(PAGES.length + 1);
    expect(within(list).getByRole('link', { name: /^Getting started guide/ })).toHaveAttribute(
      'href',
      '/guide.html',
    );
    await user.click(within(list).getByRole('link', { name: /^Scheduled/ }));
    for (const page of PAGES) {
      const links = screen.getByRole('navigation', { name: 'Settings' });
      await user.click(within(links).getByRole('link', { name: page }));
      expect(
        await screen.findByRole('heading', { level: 1, name: (title) => title.startsWith(page) }),
      ).toBeInTheDocument();
      expect(within(links).getByRole('link', { name: page })).toHaveAttribute(
        'aria-current',
        'page',
      );
    }
  }, 20_000);

  it('goes back to the list on a phone, where the links wouldn’t fit', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    api();
    const { user } = renderApp('/settings/notifications');
    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Settings' })).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });

  it.each([
    ['/accounts', 'Accounts'],
    ['/rules', 'Rules'],
    ['/scheduled', 'Scheduled'],
    ['/recurring', 'Scheduled'],
    ['/data', 'Import and export'],
    ['/payees', 'Payees'],
  ])('still opens %s', async (path, page) => {
    api();
    renderApp(path);
    expect(await screen.findByRole('link', { name: page, current: 'page' })).toBeInTheDocument();
  });

  it.each(['/categories', '/settings/categories'])(
    'opens the budget from %s, where categories are changed now',
    async (path) => {
      api();
      renderApp(path);
      expect(await screen.findByRole('button', { name: 'Previous month' })).toBeInTheDocument();
    },
  );

  it('keeps what an old address asked for', async () => {
    api();
    renderApp('/payees?payee=Bakery');
    expect(await screen.findByTestId('payee-Bakery')).toBeInTheDocument();
    expect(screen.getByLabelText('Search payees')).toHaveValue('Bakery');
    expect(screen.queryByTestId('payee-Tesco')).not.toBeInTheDocument();
  });
});
