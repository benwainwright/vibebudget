import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { account, mockApi, renderApp } from './support/harness.tsx';

const accounts = [
  account(),
  account({ id: 'pot-acc', name: 'Disposable', balance: 4200, pot: { accountId: 'acc-1', potId: 'p1', spentOn: null } }),
];
const pots = [{ id: 'p1', name: 'Disposable', balance: 4200 }];

const setup = (path: string) => {
  const api = mockApi({
    'GET /api/accounts': accounts,
    'GET /api/categories': { groups: [], categories: [] },
    'GET /api/pots/all': { accounts: [{ accountId: 'acc-1', accountName: 'Current', pots, error: null }], hiddenPotIds: [] },
    'GET /api/transactions': { items: [], nextCursor: null },
    'GET /api/pending': [],
  });
  return { api, ...renderApp(path) };
};

const side = () => screen.getByRole('navigation', { name: 'Accounts and pots' });
const highlighted = () =>
  within(side())
    .queryAllByRole('link', { current: 'page' })
    .map((link) => link.textContent);

const search = async (user: ReturnType<typeof setup>['user'], text: string) => {
  const box = await screen.findByRole('combobox', { name: 'Search transactions' });
  await user.clear(box);
  await user.type(box, text);
  await user.keyboard('{Escape}{Enter}');
};

describe('naming an account in the search', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('moves the title and the highlight to a pot, to everything, and back', async () => {
    const { user, api } = setup('/transactions?accountId=acc-1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Current' })).toBeInTheDocument();
    await waitFor(() => {
      expect(highlighted()).toEqual([expect.stringContaining('Current')]);
    });

    await search(user, 'account = Disposable');
    expect(await screen.findByRole('heading', { level: 1, name: 'Disposable' })).toBeInTheDocument();
    expect(screen.getByTestId('shown-balance')).toHaveTextContent('£42.00');
    expect(highlighted()).toEqual([expect.stringContaining('Disposable')]);
    await waitFor(() => {
      expect(api.sent('GET', '/api/transactions').some(({ query }) => query.get('accountId') === 'pot-acc')).toBe(true);
    });

    await search(user, 'account = all');
    expect(await screen.findByRole('heading', { level: 1, name: 'All transactions' })).toBeInTheDocument();
    expect(highlighted()).toEqual([]);
    await waitFor(() => {
      expect(api.sent('GET', '/api/transactions').at(-1)?.query.has('accountId')).toBe(false);
    });

    await search(user, 'payee = Cafe');
    expect(await screen.findByRole('heading', { level: 1, name: 'Current' })).toBeInTheDocument();
  }, 20_000);

  it('works from a pot’s page too', async () => {
    const { user } = setup('/pots/acc-1/p1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Disposable' })).toBeInTheDocument();
    await search(user, 'account = all');
    expect(await screen.findByRole('heading', { level: 1, name: 'All transactions' })).toBeInTheDocument();
    expect(highlighted()).toEqual([]);
  }, 20_000);
});

describe('adding a transaction from a pot’s page', () => {
  it('starts with the pot chosen', async () => {
    const { user } = setup('/pots/acc-1/p1');
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }));
    const panel = await screen.findByRole('dialog');
    expect(await within(panel).findByText('Disposable')).toBeInTheDocument();
  }, 20_000);
});
