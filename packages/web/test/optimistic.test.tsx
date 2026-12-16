import type { Transaction } from '@budget/core';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserCache, Providers } from '../src/App.tsx';
import { addTransaction, adjustBalance, inOrder, isUnsaved, tempId, updateList, updateTransactions } from '../src/cache.ts';
import { assignInBudget } from '../src/pages/BudgetPage.tsx';
import { account, emptyBudget, mockApi, page, renderApp } from './harness.tsx';

const tx = (id: string, date: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  accountId: 'acc-1',
  date,
  amount: -100,
  payee: id,
  memo: '',
  note: '',
  tags: [],
  categoryId: null,
  source: 'bank',
  recurringId: null,
  splits: [],
  transferAccountId: null,
  ...extra,
});

const pages = (...list: { items: Transaction[]; nextCursor: string | null }[]) => ({ pages: list, pageParams: list.map(() => null) });
const ids = (client: QueryClient, filters: object) =>
  (client.getQueryData(['transactions', filters]) as ReturnType<typeof pages>).pages.map((p) => p.items.map((t) => t.id));

describe('cache helpers', () => {
  it('changes and removes cached transactions, dropping ones that leave a filtered list', () => {
    const client = new QueryClient();
    client.setQueryData(['transactions', {}], pages({ items: [tx('a', '2026-12-02'), tx('b', '2026-12-01')], nextCursor: null }));
    client.setQueryData(['transactions', { uncategorised: true }], pages({ items: [tx('a', '2026-12-02')], nextCursor: null }));
    client.setQueryData(['transactions', { accountId: 'acc-2' }], pages({ items: [], nextCursor: null }));
    client.setQueryData(
      ['transactions', { recurringId: 's1' }],
      pages({ items: [tx('b', '2026-12-01', { recurringId: 's1' })], nextCursor: null }),
    );
    // A list that hasn't loaded is left alone.
    client.setQueryData(['transactions', { accountId: 'never' }], undefined);

    updateTransactions(client, (t) => (t.id === 'a' ? { ...t, categoryId: 'rent' } : t.id === 'b' ? null : t));
    expect(ids(client, {})).toEqual([['a']]);
    expect(ids(client, { uncategorised: true })).toEqual([[]]);
    expect(ids(client, { recurringId: 's1' })).toEqual([[]]);
  });

  it('adds new transactions in date order where they belong', () => {
    const client = new QueryClient();
    client.setQueryData(
      ['transactions', {}],
      pages(
        { items: [tx('d3', '2026-12-03'), tx('d2', '2026-12-02')], nextCursor: 'next' },
        { items: [tx('d1', '2026-12-01')], nextCursor: null },
      ),
    );
    client.setQueryData(['transactions', { accountId: 'acc-2' }], pages({ items: [], nextCursor: null }));
    client.setQueryData(['transactions', { recurringId: 's1' }], pages({ items: [tx('x', '2026-12-05')], nextCursor: 'more' }));

    addTransaction(client, tx('new', '2026-12-02'));
    expect(ids(client, {})).toEqual([['d3', 'new', 'd2'], ['d1']]);
    // Older than the last loaded page: it goes at the end.
    addTransaction(client, tx('old', '2026-11-01'));
    expect(ids(client, {})).toEqual([
      ['d3', 'new', 'd2'],
      ['d1', 'old'],
    ]);
    expect(ids(client, { accountId: 'acc-2' })).toEqual([[]]);
    // Older than everything loaded, with more to come: it arrives with a later page.
    addTransaction(client, tx('later', '2026-11-01', { recurringId: 's1' }));
    expect(ids(client, { recurringId: 's1' })).toEqual([['x']]);
  });

  it('adjusts balances, edits lists and orders items', () => {
    const client = new QueryClient();
    adjustBalance(client, 'acc-1', 100);
    expect(client.getQueryData(['accounts'])).toBeUndefined();
    client.setQueryData(['accounts'], [account(), account({ id: 'acc-2' })]);
    adjustBalance(client, 'acc-1', 100);
    expect((client.getQueryData(['accounts']) as { balance: number }[]).map((a) => a.balance)).toEqual([10100, 10000]);
    updateList<number>(client, ['numbers'], (list) => [...list, 1]);
    expect(client.getQueryData(['numbers'])).toBeUndefined();
    expect(inOrder([{ id: 'a' }, { id: 'b' }], ['b', 'a'])).toEqual([{ id: 'b' }, { id: 'a' }]);
    expect(isUnsaved(tempId())).toBe(true);
    expect(isUnsaved('abc')).toBe(false);
  });

  it('moves Ready to Assign and totals when money is assigned', () => {
    const budget = {
      ...emptyBudget('2026-12'),
      readyToAssign: 1000,
      groups: [
        {
          id: 'g1',
          name: 'A',
          assigned: 0,
          activity: 0,
          available: 0,
          categories: [
            {
              id: 'c1',
              name: 'C',
              hidden: false,
              target: null,
              targetSetHere: false,
              targetFunded: 0,
              targetRule: null,
              scheduled: [{ recurringId: 'r', name: 'Bill', date: '2026-12-20', amount: -500, status: 'due' as const }],
              billsShort: 500,
              assigned: 0,
              activity: 0,
              available: 0,
            },
          ],
        },
        { id: 'g2', name: 'B', assigned: 5, activity: 0, available: 5, categories: [] },
      ],
    };
    const after = assignInBudget(budget, 'c1', 300);
    expect(after).toMatchObject({ readyToAssign: 700, assigned: 300, available: 300 });
    expect(after.groups[0]).toMatchObject({ assigned: 300, available: 300 });
    // The bill still to come is short of less once there's more available.
    expect(after.groups[0]?.categories[0]).toMatchObject({ assigned: 300, available: 300, billsShort: 200 });
    expect(after.groups[1]).toBe(budget.groups[1]);
    expect(assignInBudget(budget, 'missing', 1)).toBe(budget);
  });
});

describe('optimistic writes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows money assigned straight away', async () => {
    const waiting: ((value: unknown) => void)[] = [];
    const later = (body: unknown) => () => new Promise((resolve) => waiting.push(() => resolve(body)));
    const budget = {
      ...emptyBudget('2026-12'),
      readyToAssign: 50000,
      groups: [
        {
          id: 'g1',
          name: 'Bills',
          assigned: 0,
          activity: 0,
          available: 0,
          categories: [
            {
              id: 'rent',
              name: 'Rent',
              hidden: false,
              target: null,
              targetSetHere: false,
              targetFunded: 0,
              targetRule: null,
              scheduled: [],
              billsShort: 0,
              assigned: 0,
              activity: 0,
              available: 0,
            },
          ],
        },
      ],
    };
    mockApi({
      'GET /api/budget/2026-12': budget,
      'GET /api/budget/2026-11': { status: 500, body: { error: 'No' } },
      'GET /api/budget/2027-01': emptyBudget('2027-01'),
      'GET /api/accounts': [],
      'GET /api/categories': { groups: [{ id: 'g1', name: 'Bills', sortOrder: 1 }], categories: [] },
      'PUT /api/budget/2026-12/categories/rent': later({}),
      'POST /api/groups': later({ id: 'g2', name: 'Fun', sortOrder: 2 }),
      'POST /api/categories': later({ id: 'c2', groupId: 'g1', name: 'Water', sortOrder: 2, hidden: false }),
    });
    const { user } = renderApp('/budget/2026-12');
    const rent = await screen.findByLabelText('Assigned to Rent');
    await user.clear(rent);
    await user.type(rent, '200{Enter}');
    await waitFor(() => expect(screen.getByTestId('ready-to-assign')).toHaveTextContent('£300.00'));
    expect(within(screen.getByTestId('category-Rent')).getByTestId('available')).toHaveTextContent('£200.00');

    for (const finish of waiting) finish(undefined);
  });

  it('refreshes only once the last of several writes has finished', async () => {
    const finishers: (() => void)[] = [];
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': {
        groups: [{ id: 'g1', name: 'Bills', sortOrder: 1 }],
        categories: [{ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false }],
      },
      'GET /api/transactions': page([tx('Landlord', '2026-12-02'), tx('Shop', '2026-12-01')]),
      'PATCH /api/transactions/Landlord': () => new Promise((resolve) => finishers.push(() => resolve(tx('Landlord', '2026-12-02')))),
      'PATCH /api/transactions/Shop': () => new Promise((resolve) => finishers.push(() => resolve(tx('Shop', '2026-12-01')))),
    });
    const { user } = renderApp('/transactions');
    for (const payee of ['Landlord', 'Shop']) {
      await user.click(await screen.findByLabelText(`Category for ${payee}`));
      await user.click(await screen.findByRole('option', { name: 'Rent' }));
      await waitFor(() => expect(screen.getByLabelText(`Category for ${payee}`)).toHaveValue('Rent'));
    }
    await waitFor(() => expect(finishers).toHaveLength(2));
    const before = api.sent('GET', '/api/transactions').length;
    finishers[0]!();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.sent('GET', '/api/transactions')).toHaveLength(before);
    finishers[1]!();
    await waitFor(() => expect(api.sent('GET', '/api/transactions').length).toBeGreaterThan(before));
  });

  it('loads the next page of transactions before you reach the end', async () => {
    let trigger: (entries: { isIntersecting: boolean }[]) => void = () => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof trigger) {
          trigger = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    mockApi({
      'GET /api/accounts': [],
      'GET /api/transactions': (request: { query: URLSearchParams }) =>
        request.query.get('cursor') ? page([tx('Second', '2026-11-01')]) : page([tx('First', '2026-12-01')], 'next'),
    });
    renderApp('/transactions');
    await screen.findByTestId('transaction-First');
    trigger([{ isIntersecting: false }]);
    trigger([{ isIntersecting: true }]);
    expect(await screen.findByTestId('transaction-Second')).toBeInTheDocument();
    await waitFor(() => expect(disconnect).toHaveBeenCalled());
  });

  it('shows saved category names, including hidden ones', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups: [], categories: [{ id: 'old', groupId: 'g', name: 'Old', sortOrder: 1, hidden: true }] },
      'GET /api/transactions': page([tx('Shop', '2026-12-01', { categoryId: 'old' })]),
    });
    renderApp('/transactions');
    await waitFor(() => expect(screen.getByLabelText('Category for Shop')).toHaveValue('Old'));
  });
});

describe('more optimistic writes', () => {
  it('shows a new transaction at once, greyed out until it is saved', async () => {
    let save: () => void = () => undefined;
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/transactions': page([]),
      'POST /api/transactions': () =>
        new Promise((resolve) => (save = () => resolve({ status: 201, body: tx('Corner shop', '2026-12-01') }))),
    });
    const { user } = renderApp('/transactions');
    const form = await screen.findByRole('form', { name: 'Add transaction' });
    await user.type(within(form).getByLabelText('Payee'), 'Corner shop');
    await user.type(within(form).getByLabelText('Amount'), '4.50');
    await user.click(within(form).getByRole('button', { name: 'Add' }));
    const row = await screen.findByTestId('transaction-Corner shop');
    expect(within(row).getByText('Saving…')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Delete Corner shop' })).toBeDisabled();
    save();
  });

  it('unlinks transactions from a deleted recurring transaction straight away', async () => {
    let deleted = false;
    const gym = {
      id: 's1',
      name: 'Gym',
      frequency: 'monthly',
      categoryId: null,
      conditions: [],
      sortOrder: 1,
      matched: 1,
      lastDate: null,
      lastAmount: null,
      nextDue: null,
    };
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/recurring': () => (deleted ? [] : [gym]),
      'GET /api/transactions': () => page([tx('PureGym', '2026-12-01', { recurringId: deleted ? null : 's1' }), tx('Shop', '2026-11-01')]),
      'DELETE /api/recurring/s1': () => {
        deleted = true;
        return { ok: true };
      },
    });
    const { user } = renderApp('/recurring');
    await user.click(await screen.findByRole('button', { name: 'Delete Gym' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByTestId('recurring-Gym')).not.toBeInTheDocument());
    await user.click(screen.getByRole('link', { name: 'Transactions' }));
    expect(await screen.findByTestId('transaction-PureGym')).toBeInTheDocument();
    expect(within(screen.getByTestId('transaction-PureGym')).queryByText('Gym')).not.toBeInTheDocument();
  }, 20_000);

  it('closes the rule form without saving', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/rules': [] });
    const { user } = renderApp('/rules');
    await user.click(await screen.findByRole('button', { name: 'Add rule' }));
    await screen.findByRole('form', { name: 'Rule' });
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Rule' })).not.toBeInTheDocument());
  }, 20_000);
});

describe('saved cache', () => {
  it('keeps the cache in browser storage between visits', async () => {
    mockApi({ 'GET /api/health': { ok: true } });
    render(
      <Providers env="test" persist={browserCache(localStorage, 'build-1')}>
        <p>Ready</p>
      </Providers>,
    );
    expect(await screen.findByText('Ready')).toBeInTheDocument();
  });
});
