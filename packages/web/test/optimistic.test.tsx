import type { Transaction } from '@budget/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserCache, Providers } from '../src/App.tsx';
import { adjustBalance, inOrder, isUnsaved, tempId, updateList, updateTransactions } from '../src/cache.ts';
import { assignInBudget } from '../src/pages/BudgetPage.tsx';
import { queries, useOptimistic } from '../src/queries.ts';
import { account, emptyBudget, mockApi, page, renderApp } from './harness.tsx';

const tx = (id: string, date: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  accountId: 'acc-1',
  date,
  amount: -100,
  payee: id,
  memo: '',
  memoByHand: false,
  note: '',
  tags: [],
  categoryId: null,
  categoryByHand: false,
  source: 'bank',
  recurringId: null,
  splits: [],
  transferAccountId: null,
  ...extra,
});

const pages = (...list: { items: Transaction[]; nextCursor: string | null }[]) => ({ pages: list, pageParams: list.map(() => null) });
const ids = (client: QueryClient, filters: object) =>
  (client.getQueryData(['transactions', 'list', filters]) as ReturnType<typeof pages>).pages.map((p) => p.items.map((t) => t.id));

describe('cache helpers', () => {
  it('changes and removes cached transactions, dropping ones that leave a filtered list', () => {
    const client = new QueryClient();
    client.setQueryData(['transactions', 'list', {}], pages({ items: [tx('a', '2026-12-02'), tx('b', '2026-12-01')], nextCursor: null }));
    client.setQueryData(['transactions', 'list', { accountId: 'acc-2' }], pages({ items: [], nextCursor: null }));
    client.setQueryData(
      ['transactions', 'list', { accountId: 'acc-1' }],
      pages({
        items: [tx('c', '2026-12-03'), tx('a', '2026-12-02')],
        nextCursor: null,
      }),
    );
    // A list that hasn't loaded is left alone.
    client.setQueryData(['transactions', 'list', { accountId: 'never' }], undefined);
    // So is anything else kept with transactions, which isn't a list of them.
    const activity = [{ id: 'a', payee: 'a' }];
    client.setQueryData(queries.categoryActivity('2026-12', 'rent').queryKey, activity as never);

    updateTransactions(client, (t) => (t.id === 'a' ? { ...t, categoryId: 'rent', accountId: 'acc-2' } : t.id === 'b' ? null : t));
    expect(ids(client, { accountId: 'acc-1' })).toEqual([['c']]);
    expect(ids(client, {})).toEqual([['a']]);
    expect(client.getQueryData(queries.categoryActivity('2026-12', 'rent').queryKey)).toBe(activity);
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
              targetSnoozed: false,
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
    const later = (body: unknown) => () =>
      new Promise((resolve) =>
        waiting.push(() => {
          resolve(body);
        }),
      );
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
              targetSnoozed: false,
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
    await waitFor(() => {
      expect(screen.getByTestId('ready-to-assign')).toHaveTextContent('£300.00');
    });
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
      'PATCH /api/transactions/Landlord': () =>
        new Promise((resolve) =>
          finishers.push(() => {
            resolve(tx('Landlord', '2026-12-02'));
          }),
        ),
      'PATCH /api/transactions/Shop': () =>
        new Promise((resolve) =>
          finishers.push(() => {
            resolve(tx('Shop', '2026-12-01'));
          }),
        ),
    });
    const { user } = renderApp('/transactions');
    for (const payee of ['Landlord', 'Shop']) {
      await user.click(await screen.findByLabelText(`Category for ${payee}`));
      await user.click(await screen.findByRole('option', { name: 'Rent' }));
      await waitFor(() => {
        expect(screen.getByLabelText(`Category for ${payee}`)).toHaveValue('Rent');
      });
    }
    await waitFor(() => {
      expect(finishers).toHaveLength(2);
    });
    const before = api.sent('GET', '/api/transactions').length;
    finishers[0]!();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.sent('GET', '/api/transactions')).toHaveLength(before);
    finishers[1]!();
    await waitFor(() => {
      expect(api.sent('GET', '/api/transactions').length).toBeGreaterThan(before);
    });
  });

  it('changes a category after looking at what a budget category’s activity is made of', async () => {
    let saved = tx('Landlord', '2026-12-02', { categoryId: 'rent' });
    const line = {
      id: 'rent',
      name: 'Rent',
      hidden: false,
      target: null,
      targetSetHere: false,
      targetSnoozed: false,
      targetFunded: 0,
      targetRule: null,
      scheduled: [],
      billsShort: 0,
      assigned: 0,
      activity: -100,
      available: -100,
    };
    const api = mockApi({
      'GET /api/budget/2026-12': {
        ...emptyBudget('2026-12'),
        groups: [{ id: 'g1', name: 'Bills', assigned: 0, activity: -100, available: -100, categories: [line] }],
      },
      'GET /api/budget/2026-12/categories/rent/activity': [],
      'GET /api/accounts': [account()],
      'GET /api/categories': {
        groups: [{ id: 'g1', name: 'Bills', sortOrder: 1 }],
        categories: [
          { id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false },
          { id: 'fun', groupId: 'g1', name: 'Fun', sortOrder: 2, hidden: false },
        ],
      },
      'GET /api/transactions': () => page([saved]),
      'PATCH /api/transactions/Landlord': ({ body }: { body: Partial<Transaction> }) => (saved = { ...saved, ...body }),
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: /^What makes up activity in Rent/ }));
    await waitFor(() => {
      expect(api.sent('GET', '/api/budget/2026-12/categories/rent/activity')).toHaveLength(1);
    });
    expect(await screen.findByText('No transactions this month.')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Transactions' }));
    await user.click(await screen.findByLabelText('Category for Landlord'));
    await user.click(await screen.findByRole('option', { name: 'Fun' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/Landlord')).toHaveLength(1);
    });
    await waitFor(() => {
      expect(screen.getByLabelText('Category for Landlord')).toHaveValue('Fun');
    });
  }, 20_000);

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
    await waitFor(() => {
      expect(disconnect).toHaveBeenCalled();
    });
  });

  it('shows saved category names, including hidden ones', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups: [], categories: [{ id: 'old', groupId: 'g', name: 'Old', sortOrder: 1, hidden: true }] },
      'GET /api/transactions': page([tx('Shop', '2026-12-01', { categoryId: 'old' })]),
    });
    renderApp('/transactions');
    await waitFor(() => {
      expect(screen.getByLabelText('Category for Shop')).toHaveValue('Old');
    });
  });
});

describe('more optimistic writes', () => {
  it('says so when a write fails before it is sent', async () => {
    const mutationFn = vi.fn(() => Promise.resolve());
    function Write() {
      const write = useOptimistic({
        mutationFn,
        affects: [['numbers']],
        update: () => {
          throw new Error('Unexpected data');
        },
      });
      return (
        <button
          onClick={() => {
            write.mutate(undefined);
          }}
        >
          Write
        </button>
      );
    }
    mockApi({});
    render(
      <Providers env="test">
        <Write />
      </Providers>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Write' }));
    expect(await screen.findByText('Unexpected data')).toBeInTheDocument();
    expect(mutationFn).not.toHaveBeenCalled();
  });

  it('unlinks transactions from a deleted recurring transaction straight away', async () => {
    let deleted = false;
    const gym = {
      id: 's1',
      name: 'Gym',
      frequency: 'monthly',
      categoryId: null,
      query: 'payee ~ x',
      sortOrder: 1,
      matched: 1,
      lastDate: null,
      lastAmount: null,
      nextDue: '2026-12-20',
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
    await waitFor(() => {
      expect(screen.queryByTestId('recurring-Gym')).not.toBeInTheDocument();
    });
    await user.click(screen.getByRole('link', { name: 'Transactions' }));
    expect(await screen.findByTestId('transaction-PureGym')).toBeInTheDocument();
    expect(within(screen.getByTestId('transaction-PureGym')).queryByText('Gym')).not.toBeInTheDocument();
  }, 20_000);

  it('closes the rule form without saving', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/rules': [] });
    const { user } = renderApp('/settings/rules');
    await user.click(await screen.findByRole('button', { name: 'Add rule' }));
    await screen.findByRole('form', { name: 'Rule' });
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Rule' })).not.toBeInTheDocument();
    });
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

describe('several writes at once', () => {
  it('fetches afresh what each changed once the last has finished', async () => {
    const queryClient = new QueryClient();
    const refetched = vi.spyOn(queryClient, 'invalidateQueries');
    const finish: Record<string, () => void> = {};
    function Write({ name }: { name: string }) {
      const write = useOptimistic({
        mutationFn: () => new Promise<void>((resolve) => (finish[name] = resolve)),
        affects: [[name]],
        update: () => undefined,
      });
      return (
        <button
          onClick={() => {
            write.mutate(undefined);
          }}
        >
          {name}
        </button>
      );
    }
    render(
      <QueryClientProvider client={queryClient}>
        <Write name="rules" />
        <Write name="payees" />
        <Write name="accounts" />
      </QueryClientProvider>,
    );
    const names = ['rules', 'payees', 'accounts'];
    for (const name of names) await userEvent.click(screen.getByRole('button', { name }));
    await waitFor(() => {
      expect(Object.keys(finish)).toEqual(names);
    });
    const keys = () => refetched.mock.calls.map(([filters]) => filters?.queryKey?.[0]);
    finish.rules!();
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(2);
    });
    finish.payees!();
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(1);
    });
    // Refetching now would undo the one still on its way.
    expect(keys()).toEqual([]);
    finish.accounts!();
    await waitFor(() => {
      expect(keys().sort()).toEqual([...names].sort());
    });

    // The next one by itself is as before.
    refetched.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'rules' }));
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(1);
    });
    finish.rules!();
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(0);
    });
    expect(keys()).toEqual(['rules']);
  });
});
