import { cellsIn } from '#test/support/finding.ts';
import { formatDate } from '#src/lib/format.ts';
import { SPLIT_CATEGORY_ID } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { queries } from '#src/queries/queries.ts';
import { DEFAULT_PRESET, presetRange } from '#src/lib/report-range.ts';
import { arrange } from '#src/pages/ReportsPage/SpendingTable/arrange.ts';
import { shortMonth } from '#src/lib/format.ts';
import { account, choose, closeDialog, mockApi, page, renderApp } from './support/harness.tsx';

const groups = [
  { id: 'g2', name: 'Fun', sortOrder: 2, potId: null },
  { id: 'g1', name: 'Bills', sortOrder: 1, potId: null },
];
const categories = [
  { id: 'games', groupId: 'g2', name: 'Games', sortOrder: 1, hidden: false, potId: null },
  { id: 'water', groupId: 'g1', name: 'Water', sortOrder: 2, hidden: false, potId: null },
  { id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null },
  { id: 'unused', groupId: 'g2', name: 'Unused', sortOrder: 2, hidden: false, potId: null },
];
const tx = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  accountId: 'acc-1',
  date: '2026-12-02',
  amount: -1000,
  payee: id,
  memo: '',
  note: '',
  tags: [],
  categoryId: null,
  transferAccountId: null,
  source: 'manual',
  recurringId: null,
  splits: [],
  ...extra,
});

describe('sorting transactions and their running balance', () => {
  it('sorts by a column heading, both ways, and back to newest first', async () => {
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/transactions': page([tx('Cafe'), tx('Bakery')]),
    });
    const { user } = renderApp('/transactions?accountId=all');
    await screen.findByTestId('transaction-Cafe');
    const last = () => api.sent('GET', '/api/transactions').at(-1)?.query as URLSearchParams;
    expect(last().get('sort')).toBeNull();
    expect(screen.getByRole('columnheader', { name: /Date/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );

    await user.click(screen.getByRole('button', { name: 'Sort by payee' }));
    await waitFor(() => {
      expect([last().get('sort'), last().get('order')]).toEqual(['payee', 'asc']);
    });
    expect(screen.getByRole('columnheader', { name: /Payee/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await user.click(screen.getByRole('button', { name: 'Sort by payee' }));
    await waitFor(() => {
      expect(last().get('order')).toBe('desc');
    });
    await user.click(screen.getByRole('button', { name: 'Sort by amount' }));
    await waitFor(() => {
      expect([last().get('sort'), last().get('order')]).toEqual(['amount', 'asc']);
    });

    const date = screen.getByRole('columnheader', { name: /Date/ });
    await user.click(screen.getByRole('button', { name: 'Sort by date' }));
    await waitFor(() => {
      expect(date).toHaveAttribute('aria-sort', 'descending');
    });
    await user.click(screen.getByRole('button', { name: 'Sort by date' }));
    await waitFor(() => {
      expect([last().get('sort'), last().get('order')]).toEqual(['date', 'asc']);
    });
    expect(date).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.queryByRole('columnheader', { name: 'Balance' })).not.toBeInTheDocument();
  }, 30_000);

  it('keeps the rows on screen, faded, until the new ones come, but not another account’s', async () => {
    const found = Promise.withResolvers();
    mockApi({
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/transactions': ({ query }: { query: URLSearchParams }) => {
        if (query.get('accountId') === 'acc-2') {
          return new Promise(() => undefined);
        }
        return query.has('sort') ? found.promise : page([tx('Cafe')]);
      },
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    const row = await screen.findByTestId('transaction-Cafe');
    await user.click(screen.getByRole('button', { name: 'Sort by payee' }));
    expect(screen.getByRole('columnheader', { name: /Payee/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    expect(row).toBeInTheDocument();
    expect(row.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('columnheader', { name: 'Balance' })).toBeInTheDocument();
    found.resolve(page([tx('Bakery')]));
    expect(await screen.findByTestId('transaction-Bakery')).toBeInTheDocument();
    expect(row).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Balance' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /Savings/ }));
    expect(screen.queryByTestId('transaction-Bakery')).not.toBeInTheDocument();
  });

  it('shows the running balance for one account in date order, and reads the order from the address', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/transactions': ({ query }: { query: URLSearchParams }) =>
        page(
          query.get('sort') === 'category'
            ? [tx('Cafe')]
            : [tx('Cafe', { balance: 5000 }), tx('Bakery', { balance: -2500 })],
        ),
    });
    const { unmount } = renderApp('/transactions?accountId=acc-1');
    expect(
      within(await screen.findByTestId('transaction-Cafe')).getByTestId('balance'),
    ).toHaveTextContent('£50.00');
    expect(
      within(screen.getByTestId('transaction-Bakery')).getByTestId('balance'),
    ).toHaveTextContent('-£25.00');
    expect(screen.getByRole('columnheader', { name: 'Balance' })).toBeInTheDocument();
    unmount();

    renderApp('/transactions?accountId=acc-1&sort=category&order=desc');
    await screen.findByTestId('transaction-Cafe');
    expect(screen.getByRole('columnheader', { name: /Category/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    expect(screen.queryByRole('columnheader', { name: 'Balance' })).not.toBeInTheDocument();
  }, 30_000);

  it('uses a column’s first order when the address has none, and ignores a sort it doesn’t know', async () => {
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/transactions': page([tx('Cafe')]),
    });
    const sorts = () =>
      api
        .sent('GET', '/api/transactions')
        .map(
          (request) => `${String(request.query.get('sort'))} ${String(request.query.get('order'))}`,
        );
    const { unmount } = renderApp('/transactions?sort=account');
    await screen.findByTestId('transaction-Cafe');
    await waitFor(() => {
      expect(sorts()).toContain('account asc');
    });
    unmount();
    renderApp('/transactions?sort=colour&order=asc');
    await screen.findByTestId('transaction-Cafe');
    expect(screen.getByRole('columnheader', { name: /Date/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await waitFor(() => {
      expect(sorts()).toContain('date asc');
    });
    expect(sorts().some((sort) => sort.startsWith('colour'))).toBe(false);
  });

  it('keys each order of the list apart, leaving the usual order out', () => {
    expect(queries.transactions({ sort: 'date', order: 'desc' }).queryKey).toEqual([
      'transactions',
      'list',
      {},
    ]);
    expect(queries.transactions({ order: 'asc' }).queryKey).toEqual([
      'transactions',
      'list',
      { sort: 'date', order: 'asc' },
    ]);
    expect(queries.transactions({ sort: 'payee' }).queryKey).toEqual([
      'transactions',
      'list',
      { sort: 'payee', order: 'desc' },
    ]);
  });
});

const pots = (accountId: string, name: string) => ({
  accountId,
  accountName: accountId,
  pots: [{ id: name, name, balance: 100 }],
  error: null,
});

describe('pots in the sidebar', () => {
  it('lists every pot, and hides the ones you choose', async () => {
    let hiddenPotIds: string[] = ['holiday'];
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/pots/all': () => ({
        accounts: [
          {
            accountId: 'acc-1',
            accountName: 'Current',
            pots: [
              { id: 'bills', name: 'Bills', balance: 12_000 },
              { id: 'holiday', name: 'Holiday', balance: 50_000 },
            ],
            error: null,
          },
        ],
        hiddenPotIds,
      }),
      'PATCH /api/pots/settings': ({ body }: { body: { hiddenPotIds: string[] } }) => {
        hiddenPotIds = body.hiddenPotIds;
        return {};
      },
    });
    const { user } = renderApp('/settings/data');
    const nav = await screen.findByTestId('pots-nav');
    expect(await within(nav).findByText('Bills')).toBeInTheDocument();
    expect(within(nav).getByText('£120.00')).toBeInTheDocument();
    expect(within(nav).getByText('Holiday')).not.toBeVisible();
    expect(within(nav).getByText('Hidden pots (1)')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Choose which pots show' }));
    const holiday = await screen.findByRole('menuitemcheckbox', { name: 'Holiday' });
    expect(holiday).not.toBeChecked();
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Holiday' }));
    expect(await within(nav).findByText('Holiday')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Bills' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Holiday' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/pots/settings').at(-1)?.body).toEqual({
        hiddenPotIds: ['bills', 'holiday'],
      });
    });
    expect(await within(nav).findByText('Hidden pots (2)')).toBeVisible();
  }, 20_000);

  it('names each account when there are several, and says when pots can’t be read', async () => {
    mockApi({
      'GET /api/accounts': [
        account({ id: 'a', name: 'Joint' }),
        account({ id: 'b', name: 'Personal' }),
      ],
      'GET /api/pots/all': {
        accounts: [
          { accountId: 'a', accountName: 'Joint', pots: [], error: null },
          {
            accountId: 'b',
            accountName: 'Personal',
            pots: [],
            error: 'Monzo needs you to re-approve access.',
          },
        ],
        hiddenPotIds: [],
      },
    });
    renderApp('/settings/data');
    const nav = await screen.findByTestId('pots-nav');
    expect(await within(nav).findByText('Joint')).toBeInTheDocument();
    expect(within(nav).getByText('No pots.')).toBeInTheDocument();
    expect(within(nav).getByText(/Couldn’t read the pots: Monzo needs you/)).toBeInTheDocument();
  });

  it('leaves out the pots of an account that’s hidden or closed', async () => {
    mockApi({
      'GET /api/accounts': [
        account(),
        account({ id: 'hidden', name: 'Hidden', hidden: true }),
        account({ id: 'closed', name: 'Closed', closed: true }),
      ],
      'GET /api/pots/all': {
        accounts: [
          pots('acc-1', 'Shown pot'),
          pots('hidden', 'Hidden pot'),
          pots('closed', 'Closed pot'),
        ],
        hiddenPotIds: [],
      },
    });
    renderApp('/settings/data');
    const nav = await screen.findByTestId('pots-nav');
    expect(await within(nav).findByText('Shown pot')).toBeInTheDocument();
    expect(within(nav).queryByText('Hidden pot')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Closed pot')).not.toBeInTheDocument();
    expect(screen.getByText('Hidden')).not.toBeVisible();
  });

  it('opens a pot, its own account, with what it holds and the money moved in and out as transfers', async () => {
    const holiday = { id: 'holiday', name: 'Holiday', balance: 50_000 };
    const potAccount = account({
      id: 'pot-acc',
      name: 'Holiday',
      type: 'savings',
      balance: 47_500,
      pot: { accountId: 'acc-1', potId: 'holiday' },
    });
    const api = mockApi({
      'GET /api/transactions': {
        items: [
          {
            id: 't1',
            accountId: 'pot-acc',
            date: '2026-12-09',
            amount: -2500,
            payee: 'Holiday',
            memo: '',
            note: '',
            tags: [],
            categoryId: 'transfer',
            source: 'bank',
            recurringId: null,
            splits: [],
            transferAccountId: 'acc-1',
            balance: 47_500,
          },
        ],
        nextCursor: null,
      },
      'GET /api/accounts': [account(), potAccount],
      'GET /api/categories': {
        groups: [{ ...groups[0], potId: 'holiday' }],
        categories: [{ ...categories[0], potId: 'holiday' }, categories[1]],
      },
      'GET /api/pots/all': {
        accounts: [{ accountId: 'acc-1', accountName: 'Current', pots: [holiday], error: null }],
        hiddenPotIds: [],
      },
    });
    const { user } = renderApp('/settings/data');
    const sidebar = await screen.findByTestId('pots-nav');
    expect(screen.getAllByText('Holiday')).toHaveLength(1);
    await user.click(await within(sidebar).findByText('Holiday'));
    expect(await screen.findByRole('heading', { name: 'Holiday' })).toBeInTheDocument();
    expect(screen.getByTestId('shown-balance')).toHaveTextContent('£475.00');
    expect(await screen.findByTestId('transaction-Holiday')).toBeInTheDocument();
    expect(api.sent('GET', '/api/transactions').at(-1)?.query.get('accountId')).toBe('pot-acc');
    expect(screen.queryByText('Money moved in and out')).not.toBeInTheDocument();
  });

  it('says when a pot has no moves, holds nothing in the budget, or has no account yet', async () => {
    mockApi({
      'GET /api/accounts': [
        account(),
        account({ id: 'quiet-acc', name: 'Quiet', pot: { accountId: 'acc-1', potId: 'quiet' } }),
      ],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/pots/all': { accounts: [], hiddenPotIds: [] },
      'GET /api/transactions': { items: [], nextCursor: null },
    });
    const { unmount } = renderApp('/pots/acc-1/quiet');
    expect(
      await screen.findByText('Money you move in or out of this pot shows here.'),
    ).toBeInTheDocument();
    unmount();
    renderApp('/pots/acc-1/new');
    expect(
      await screen.findByText(
        'This pot’s transactions show here after its account next syncs with the bank.',
      ),
    ).toBeInTheDocument();
  });

  it('shows a pot’s transactions even when the categories won’t load', async () => {
    const api = mockApi({
      'GET /api/accounts': [
        account(),
        account({ id: 'quiet-acc', name: 'Quiet', pot: { accountId: 'acc-1', potId: 'quiet' } }),
      ],
      'GET /api/categories': { status: 500, body: { error: 'x' } },
      'GET /api/pots/all': { accounts: [], hiddenPotIds: [] },
      'GET /api/transactions': { items: [], nextCursor: null },
    });
    renderApp('/pots/acc-1/quiet');
    expect(
      await screen.findByText('Money you move in or out of this pot shows here.'),
    ).toBeInTheDocument();
    expect(api.sent('GET', '/api/categories').length).toBeLessThan(5);
  });

  it('lists a pot’s card payments that are still pending, with the balance they leave', async () => {
    mockApi({
      'GET /api/accounts': [
        account(),
        account({
          id: 'fun-acc',
          name: 'Fun pot',
          balance: 5000,
          pot: { accountId: 'acc-1', potId: 'fun' },
        }),
      ],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/pots/all': { accounts: [], hiddenPotIds: [] },
      'GET /api/transactions': { items: [], nextCursor: null },
      'GET /api/pending': (request: { query: URLSearchParams }) =>
        request.query.get('accountId') === 'acc-1'
          ? []
          : [
              {
                accountId: 'fun-acc',
                importId: 'tx-1',
                date: '2026-12-14',
                amount: -360,
                payee: 'Tea Room',
                memo: '',
                categoryId: null,
                transferAccountId: null,
                chosen: false,
                recurringId: null,
              },
            ],
    });
    renderApp('/pots/acc-1/fun');
    const pending = await screen.findByTestId('pending-Tea Room');
    expect(pending).toHaveTextContent('-£3.60');
    await waitFor(() => {
      expect(pending).toHaveTextContent('£46.40');
    });
  });

  it('says when the accounts can’t be read on a pot’s page', async () => {
    mockApi({
      'GET /api/accounts': { status: 500, body: { error: 'Database asleep' } },
      'GET /api/pots/all': { accounts: [], hiddenPotIds: [] },
    });
    renderApp('/pots/acc-1/quiet');
    expect(await screen.findAllByText('Couldn’t load this pot')).not.toHaveLength(0);
  });

  it('leaves the heading out without an account that has pots', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/pots/all': { accounts: [], hiddenPotIds: [] },
    });
    renderApp('/settings/data');
    await screen.findByText('Current');
    expect(screen.queryByTestId('pots-nav')).not.toBeInTheDocument();
  });

  it('says why the pots couldn’t load, rather than leaving them out', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/pots/all': { status: 500, body: { error: 'Monzo is down' } },
    });
    renderApp('/settings/data');
    expect(await screen.findByText('Couldn’t load your pots')).toBeInTheDocument();
  });
});

const row = (categoryId: string | null) => ({ categoryId, amounts: [1], total: 1 });

const line = ({
  id,
  categoryId,
  amount,
  extra = {},
}: {
  id: string;
  categoryId: string | null;
  amount: number;
  extra?: Record<string, unknown>;
}) => ({
  id,
  transactionId: id,
  date: '2026-11-20',
  payee: id,
  account: 'Current',
  memo: '',
  categoryId,
  amount,
  ...extra,
});

describe('spending report', () => {
  it('puts categories under their groups in budget order, with what has no group last', () => {
    expect(
      arrange({
        rows: [row('games'), row(null), row('water'), row('gone'), row('rent')],
        groups,
        categories,
      }).map((section) => [section.name, section.rows.map((item) => item.name)]),
    ).toEqual([
      ['Bills', ['Rent', 'Water']],
      ['Fun', ['Games']],
      ['Other', ['Uncategorised', 'A deleted category']],
    ]);
    expect(arrange({ rows: [], groups, categories })).toEqual([]);
    expect(shortMonth('2026-12')).toBe('Dec 2026');
  });

  it('shows spending by category and month, with totals and averages, over the months chosen', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups, categories },
      'GET /api/reports/spending': ({ query }: { query: URLSearchParams }) => ({
        months: [query.get('from')?.slice(0, 7), query.get('to')?.slice(0, 7)],
        rows: [
          { categoryId: 'rent', amounts: [100_000, 100_000], total: 200_000 },
          { categoryId: 'games', amounts: [0, 3000], total: 3000 },
        ],
        income: [
          { categoryId: null, amounts: [0, 500], total: 500 },
          { categoryId: 'income', amounts: [250_000, 250_000], total: 500_000 },
        ],
      }),
    });
    const { user } = renderApp('/reports');
    const table = await screen.findByRole('table', { name: 'Spending by category and month' });
    const { from, to } = presetRange(DEFAULT_PRESET);
    expect(api.sent('GET', '/api/reports/spending')[0]?.query.toString()).toBe(
      `from=${from}&to=${to}`,
    );
    const cells = (testId: string) =>
      cellsIn(within(table).getByTestId(testId)).map((cell) => cell.textContent);
    expect(cells('group-Bills')).toEqual([
      'Bills',
      '£1,000.00',
      '£1,000.00',
      '£2,000.00',
      '£1,000.00',
    ]);
    expect(cells('row-Games')).toEqual(['Games', '–£0.00', '£30.00', '£30.00', '£15.00']);
    expect(
      cellsIn(await within(table).findByTestId('row-total')).map((cell) => cell.textContent),
    ).toEqual(['£1,000.00', '£1,030.00', '£2,030.00', '£1,015.00']);
    expect(cells('income-Income')).toEqual([
      'Income',
      '£2,500.00',
      '£2,505.00',
      '£5,005.00',
      '£2,502.50',
    ]);
    expect(cells('income-Ready to Assign')).toEqual([
      'Ready to Assign',
      '£2,500.00',
      '£2,500.00',
      '£5,000.00',
      '£2,500.00',
    ]);
    expect(cells('income-Uncategorised')).toEqual([
      'Uncategorised',
      '–£0.00',
      '£5.00',
      '£5.00',
      '£2.50',
    ]);
    expect(cells('row-left')).toEqual(['£1,500.00', '£1,475.00', '£2,975.00', '£1,487.50']);

    await choose({ user, container: document.body, label: 'Dates shown', option: 'Last 6 months' });
    await waitFor(() => {
      expect(api.sent('GET', '/api/reports/spending').at(-1)?.query.get('from')).toBe(
        presetRange('6').from,
      );
    });
    await user.click(screen.getByRole('tab', { name: 'Spending by category' }));
    expect(screen.getByRole('tab', { name: 'Spending by category' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('lists the transactions behind an amount, by category for a group', async () => {
    const behind = new Map([
      [
        'rent,water',
        [
          line({ id: 'Landlord', categoryId: 'rent', amount: 100_000 }),
          line({ id: 'Thames', categoryId: 'water', amount: 3000, extra: { memo: 'Bill' } }),
          line({ id: '', categoryId: 'water', amount: -500 }),
        ],
      ],
      [
        'games',
        Array.from({ length: 30 }, (_item, index) =>
          line({ id: `Game ${String(index)}`, categoryId: 'games', amount: 100 }),
        ),
      ],
    ]);
    let isFail = false;
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups, categories },
      'GET /api/reports/spending': {
        months: ['2026-10', '2026-11', '2026-12'],
        rows: [
          { categoryId: 'rent', amounts: [0, 100_000, 0], total: 100_000 },
          { categoryId: 'water', amounts: [2000, 2500, 0], total: 4500 },
          { categoryId: 'games', amounts: [0, 0, 3000], total: 3000 },
          { categoryId: null, amounts: [0, 0, 700], total: 700 },
        ],
        income: [{ categoryId: 'income', amounts: [0, 250_000, 0], total: 250_000 }],
      },
      'GET /api/reports/spending/activity': ({ query }: { query: URLSearchParams }): unknown =>
        isFail
          ? { status: 500, body: { error: 'Database asleep' } }
          : (behind.get(query.get('categories') ?? '') ?? []),
    });
    const { user } = renderApp('/reports?from=2026-10-10&to=2026-12-05');
    const asked = () => api.sent('GET', '/api/reports/spending/activity').at(-1)?.query.toString();
    const table = await screen.findByRole('table', { name: 'Spending by category and month' });

    await user.click(within(table).getByRole('button', { name: 'Bills, Nov 2026: £1,025.00' }));
    const bills = within(await screen.findByRole('table', { name: 'Bills, November 2026' }));
    expect(asked()).toBe('from=2026-11-01&to=2026-11-30&kind=spending&categories=rent%2Cwater');
    expect(bills.getByTestId('activity-category-Rent')).toHaveTextContent('£1,000.00');
    expect(bills.getByTestId('activity-category-Water')).toHaveTextContent('£25.00');
    expect(bills.getAllByTestId('activity').map((row) => row.textContent)).toEqual([
      `${formatDate('2026-11-20')}Landlord Current£1,000.00`,
      `${formatDate('2026-11-20')}Thames Bill · Current£30.00`,
      `${formatDate('2026-11-20')}No payee Current-£5.00`,
    ]);
    expect(bills.getByTestId('activity-total')).toHaveTextContent('£1,025.00');
    expect(bills.getByRole('link', { name: 'Landlord' })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('payee = Landlord and date = 2026-11-20')}`,
    );
    await closeDialog(user);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(within(table).getByRole('button', { name: 'Water, Oct 2026: £20.00' }));
    await waitFor(() => {
      expect(asked()).toBe('from=2026-10-10&to=2026-10-31&kind=spending&categories=water');
    });
    await closeDialog(user);
    await user.click(within(table).getByRole('button', { name: 'Uncategorised, Dec 2026: £7.00' }));
    await waitFor(() => {
      expect(asked()).toBe('from=2026-12-01&to=2026-12-05&kind=spending&categories=none');
    });
    await closeDialog(user);

    await user.click(within(table).getByRole('button', { name: 'Games, total: £30.00' }));
    const games = within(
      await screen.findByRole('table', {
        name: `Games, ${formatDate('2026-10-10')} to ${formatDate('2026-12-05')}`,
      }),
    );
    expect(asked()).toBe('from=2026-10-10&to=2026-12-05&kind=spending&categories=games');
    expect(games.queryByTestId('activity-category-Games')).not.toBeInTheDocument();
    expect(games.getAllByTestId('activity')).toHaveLength(25);
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => {
      expect(games.getAllByTestId('activity')).toHaveLength(30);
    });
    await closeDialog(user);

    isFail = true;
    await user.click(
      within(table).getByRole('button', { name: 'Ready to Assign, Nov 2026: £2,500.00' }),
    );
    expect(await screen.findByText('Couldn’t load the transactions')).toBeInTheDocument();
    expect(asked()).toBe('from=2026-11-01&to=2026-11-30&kind=income&categories=income');
  }, 30_000);

  it('shows the whole report when it was fetched before opening', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups, categories },
      'GET /api/reports/spending': {
        months: ['2026-12'],
        rows: [
          ...categories.map(({ id }) => row(id)),
          ...Array.from({ length: 30 }, (_item, index) => row(`gone-${String(index)}`)),
        ],
        income: [],
      },
    });
    const { user } = renderApp('/settings/data');
    await waitFor(() => {
      expect(api.sent('GET', '/api/reports/spending')).toHaveLength(1);
    });
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Reports',
      }),
    );
    expect(await screen.findByTestId('group-Other')).toBeInTheDocument();
    expect(screen.getByTestId('row-Rent')).toBeInTheDocument();
  });

  it('says when nothing was spent, and when the report fails', async () => {
    let isFail = false;
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/spending': () =>
        isFail
          ? { status: 400, body: { error: 'A report covers at most 60 months' } }
          : { months: ['2026-12'], rows: [], income: [] },
    });
    const { user } = renderApp('/reports?tab=spending');
    expect(
      await screen.findByText(/^Nothing was spent or paid in between these dates/),
    ).toBeInTheDocument();
    isFail = true;
    await choose({
      user,
      container: document.body,
      label: 'Dates shown',
      option: 'Last 24 months',
    });
    expect(await screen.findByText('A report covers at most 60 months')).toBeInTheDocument();
  });
});

describe('pending card payments', () => {
  const pendingPayment = {
    accountId: 'acc-1',
    importId: 'p1',
    date: '2026-12-16',
    amount: -350,
    payee: 'Coffee Cart',
    memo: '',
    categoryId: null,
    transferAccountId: null,
    chosen: false,
    recurringId: null,
  };

  it('shows them greyed above the rest, only in the usual order and unfiltered', async () => {
    const api = mockApi({
      'GET /api/accounts': [account({ balance: 1000 })],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/pending': [pendingPayment],
      'GET /api/transactions': page([tx('Cafe', { balance: 1000 })]),
    });
    const { user, unmount } = renderApp('/transactions?accountId=all');
    const row = await screen.findByTestId('pending-Coffee Cart');
    expect(row).toHaveTextContent('Pending');
    expect(row).toHaveTextContent('-£3.50');
    expect(row).toHaveTextContent('Current');
    expect(
      screen.getByText(/Pending card payments aren’t in the account’s balance/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sort by payee' }));
    await waitFor(() => {
      expect(screen.queryByTestId('pending-Coffee Cart')).not.toBeInTheDocument();
    });
    unmount();

    renderApp('/transactions?accountId=acc-1');
    expect(
      within(await screen.findByTestId('pending-Coffee Cart')).getByTestId('balance'),
    ).toHaveTextContent('£6.50');
    await waitFor(() => {
      expect(
        api
          .sent('GET', '/api/pending')
          .some((request) => request.query.get('accountId') === 'acc-1'),
      ).toBe(true);
    });
  });

  it('settles one now, rather than waiting for the bank', async () => {
    let isSettled = false;
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/pending': () => (isSettled ? [] : [pendingPayment]),
      'GET /api/transactions': () =>
        page(isSettled ? [tx('Coffee Cart'), tx('Cafe')] : [tx('Cafe')]),
      'POST /api/pending/acc-1/p1/settle': () => {
        isSettled = true;
        return tx('Coffee Cart');
      },
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    await user.click(
      within(await screen.findByTestId('pending-Coffee Cart')).getByRole('button', {
        name: 'Settle Coffee Cart now',
      }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId('pending-Coffee Cart')).not.toBeInTheDocument();
    });
    expect(await screen.findByTestId('transaction-Coffee Cart')).toBeInTheDocument();
    expect(api.sent('POST', '/api/pending/acc-1/p1/settle')).toHaveLength(1);
  });

  it('settles one only once the category just chosen for it is saved', async () => {
    const saving = Promise.withResolvers();
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/pending': [pendingPayment],
      'GET /api/transactions': page([tx('Cafe')]),
      'PUT /api/pending/acc-1/p1': () => saving.promise,
      'POST /api/pending/acc-1/p1/settle': tx('Coffee Cart'),
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    const row = await screen.findByTestId('pending-Coffee Cart');
    await user.click(
      within(row).getByRole('button', { name: /^Category for pending Coffee Cart:/ }),
    );
    await user.click(await screen.findByRole('option', { name: 'Games' }));
    await waitFor(() => {
      expect(api.sent('PUT', '/api/pending/acc-1/p1')).toHaveLength(1);
    });
    await user.click(within(row).getByRole('button', { name: 'Settle Coffee Cart now' }));
    await waitFor(() => {
      expect(screen.queryByTestId('pending-Coffee Cart')).not.toBeInTheDocument();
    });
    expect(api.sent('POST', '/api/pending/acc-1/p1/settle')).toHaveLength(0);
    saving.resolve(pendingPayment);
    await waitFor(() => {
      expect(api.sent('POST', '/api/pending/acc-1/p1/settle')).toHaveLength(1);
    });
  });

  it('shows ones paired with what was typed in, with its payee and category', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/pending': [
        { ...pendingPayment, payee: 'Pret', typedId: 't1' },
        {
          ...pendingPayment,
          importId: 'p2',
          payee: 'Tesco',
          categoryId: SPLIT_CATEGORY_ID,
          typedId: 't2',
        },
      ],
      'GET /api/transactions': page([]),
    });
    renderApp('/transactions?accountId=acc-1');
    expect(await screen.findByTestId('pending-Pret')).toHaveTextContent('Typed in');
    const tesco = screen.getByTestId('pending-Tesco');
    expect(tesco).toHaveTextContent('Split');
    expect(within(tesco).queryByLabelText('Category for pending Tesco')).not.toBeInTheDocument();
  });

  it('categorises one, keeping the choice for when it settles', async () => {
    let saved: Record<string, unknown> = pendingPayment;
    const api = mockApi({
      'GET /api/accounts': [account(), account({ id: 'cash', name: 'Cash' })],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/pending': () => [
        saved,
        { ...pendingPayment, importId: 'p2', payee: 'Bus', recurringId: 'bus' },
        { ...pendingPayment, importId: 'p3', payee: 'Gym', recurringId: 'gone' },
      ],
      'GET /api/recurring': [{ id: 'bus', name: 'Bus pass' }],
      'GET /api/transactions': page([]),
      'PUT /api/pending/acc-1/p1': ({ body }: { body: { categoryId: string } }) => {
        saved = { ...saved, ...body };
        return saved;
      },
    });
    const { user } = renderApp('/transactions');
    const row = await screen.findByTestId('pending-Coffee Cart');
    expect(
      await within(screen.getByTestId('pending-Bus')).findByText('Bus pass'),
    ).toBeInTheDocument();
    expect(within(screen.getByTestId('pending-Gym')).getByText('Recurring')).toBeInTheDocument();
    await user.click(
      within(row).getByRole('button', { name: /^Category for pending Coffee Cart:/ }),
    );
    await user.click(await screen.findByRole('option', { name: 'Games' }));
    await waitFor(() => {
      expect(api.sent('PUT', '/api/pending/acc-1/p1')[0]?.body).toEqual({
        categoryId: 'games',
        transferAccountId: null,
      });
    });
    await waitFor(() => {
      expect(
        within(row).getByRole('button', { name: 'Category for pending Coffee Cart: Games' }),
      ).toBeInTheDocument();
    });
    await user.click(
      within(row).getByRole('button', { name: /^Category for pending Coffee Cart:/ }),
    );
    expect(screen.queryByRole('option', { name: /Split/ })).not.toBeInTheDocument();
  }, 20_000);

  it('leaves their balance blank when the account’s isn’t known', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/pending': [
        pendingPayment,
        { ...pendingPayment, importId: 'p0', date: '2026-12-15', amount: -100, payee: 'Bus' },
      ],
      'GET /api/transactions': page([]),
    });
    renderApp('/transactions?accountId=acc-1');
    expect(
      within(await screen.findByTestId('pending-Coffee Cart')).queryByTestId('balance'),
    ).toBeNull();
  }, 15_000);

  it('says nothing when there are none', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/pending': [],
      'GET /api/transactions': page([tx('Cafe')]),
    });
    renderApp('/transactions');
    await screen.findByTestId('transaction-Cafe');
    expect(screen.queryByText(/Pending card payments/)).not.toBeInTheDocument();
  });
});
