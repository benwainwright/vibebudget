import { screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { addTransaction } from '../src/cache.ts';
import { queries, reportMonths } from '../src/queries.ts';
import { arrange, shortMonth } from '../src/pages/ReportsPage.tsx';
import { account, mockApi, page, renderApp } from './harness.tsx';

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
    expect(screen.getByRole('columnheader', { name: /Date/ })).toHaveAttribute('aria-sort', 'descending');

    await user.click(screen.getByRole('button', { name: 'Sort by payee' }));
    await waitFor(() => expect([last().get('sort'), last().get('order')]).toEqual(['payee', 'asc']));
    expect(screen.getByRole('columnheader', { name: /Payee/ })).toHaveAttribute('aria-sort', 'ascending');
    await user.click(screen.getByRole('button', { name: 'Sort by payee' }));
    await waitFor(() => expect(last().get('order')).toBe('desc'));
    await user.click(screen.getByRole('button', { name: 'Sort by amount' }));
    await waitFor(() => expect([last().get('sort'), last().get('order')]).toEqual(['amount', 'asc']));

    // Dates newest first, which is the usual order, then oldest first.
    const date = screen.getByRole('columnheader', { name: /Date/ });
    await user.click(screen.getByRole('button', { name: 'Sort by date' }));
    await waitFor(() => expect(date).toHaveAttribute('aria-sort', 'descending'));
    await user.click(screen.getByRole('button', { name: 'Sort by date' }));
    await waitFor(() => expect([last().get('sort'), last().get('order')]).toEqual(['date', 'asc']));
    expect(date).toHaveAttribute('aria-sort', 'ascending');
    // No running balance across all accounts.
    expect(screen.queryByRole('columnheader', { name: 'Balance' })).not.toBeInTheDocument();
  }, 30_000);

  it('shows the running balance for one account in date order, and reads the order from the address', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/transactions': ({ query }: { query: URLSearchParams }) =>
        page(query.get('sort') === 'category' ? [tx('Cafe')] : [tx('Cafe', { balance: 5000 }), tx('Bakery', { balance: -2500 })]),
      'POST /api/transactions': { status: 201, body: tx('New') },
    });
    const { user, unmount } = renderApp('/transactions?accountId=acc-1');
    expect(within(await screen.findByTestId('transaction-Cafe')).getByTestId('balance')).toHaveTextContent('£50.00');
    expect(within(screen.getByTestId('transaction-Bakery')).getByTestId('balance')).toHaveTextContent('-£25.00');
    expect(screen.getByRole('columnheader', { name: 'Balance' })).toBeInTheDocument();

    // A new transaction has no balance until the server has it.
    await user.type(screen.getByLabelText('Payee'), 'New');
    await user.type(screen.getByLabelText('Amount'), '5');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    unmount();

    renderApp('/transactions?accountId=acc-1&sort=category&order=desc');
    await screen.findByTestId('transaction-Cafe');
    expect(screen.getByRole('columnheader', { name: /Category/ })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.queryByRole('columnheader', { name: 'Balance' })).not.toBeInTheDocument();
  }, 30_000);

  it('uses a column’s first order when the address has none, and ignores a sort it doesn’t know', async () => {
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/transactions': page([tx('Cafe')]),
    });
    const sorts = () => api.sent('GET', '/api/transactions').map((request) => `${request.query.get('sort')} ${request.query.get('order')}`);
    const { unmount } = renderApp('/transactions?sort=account');
    await screen.findByTestId('transaction-Cafe');
    await waitFor(() => expect(sorts()).toContain('account asc'));
    unmount();
    renderApp('/transactions?sort=colour&order=asc');
    await screen.findByTestId('transaction-Cafe');
    expect(screen.getByRole('columnheader', { name: /Date/ })).toHaveAttribute('aria-sort', 'ascending');
    await waitFor(() => expect(sorts()).toContain('date asc'));
    expect(sorts().some((sort) => sort.startsWith('colour'))).toBe(false);
  });

  it('only puts a new transaction straight into lists that are newest first', () => {
    const client = new QueryClient();
    const sorted = queries.transactions({ sort: 'payee', order: 'asc' }).queryKey;
    const usual = queries.transactions({ sort: 'date', order: 'desc' }).queryKey;
    expect(usual).toEqual(['transactions', {}]);
    expect(queries.transactions({ order: 'asc' }).queryKey).toEqual(['transactions', { sort: 'date', order: 'asc' }]);
    expect(queries.transactions({ sort: 'payee' }).queryKey).toEqual(['transactions', { sort: 'payee', order: 'desc' }]);
    const empty = { pages: [{ items: [], nextCursor: null }], pageParams: [null] };
    client.setQueryData(sorted, empty);
    client.setQueryData(usual, empty);
    addTransaction(client, tx('New') as never);
    expect(client.getQueryData<typeof empty>(sorted)?.pages[0]?.items).toEqual([]);
    expect(client.getQueryData<typeof empty>(usual)?.pages[0]?.items).toHaveLength(1);
  });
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
              { id: 'bills', name: 'Bills', balance: 12000 },
              { id: 'holiday', name: 'Holiday', balance: 50000 },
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
    const { user } = renderApp('/data');
    const nav = await screen.findByTestId('pots-nav');
    expect(await within(nav).findByText('Bills')).toBeInTheDocument();
    expect(within(nav).getByText('£120.00')).toBeInTheDocument();
    expect(within(nav).queryByText('Holiday')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Choose which pots show' }));
    const holiday = await screen.findByRole('checkbox', { name: 'Holiday' });
    expect(holiday).not.toBeChecked();
    await user.click(screen.getByRole('menuitem', { name: 'Holiday' }));
    expect(await within(nav).findByText('Holiday')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Bills' }));
    await user.click(screen.getByRole('menuitem', { name: 'Holiday' }));
    await waitFor(() => expect(api.sent('PATCH', '/api/pots/settings').at(-1)?.body).toEqual({ hiddenPotIds: ['bills', 'holiday'] }));
    expect(await within(nav).findByText('All pots hidden.')).toBeInTheDocument();
  }, 20_000);

  it('names each account when there are several, and says when pots can’t be read', async () => {
    mockApi({
      'GET /api/accounts': [account({ id: 'a', name: 'Joint' }), account({ id: 'b', name: 'Personal' })],
      'GET /api/pots/all': {
        accounts: [
          { accountId: 'a', accountName: 'Joint', pots: [], error: null },
          { accountId: 'b', accountName: 'Personal', pots: [], error: 'Monzo needs you to re-approve access.' },
        ],
        hiddenPotIds: [],
      },
    });
    renderApp('/data');
    const nav = await screen.findByTestId('pots-nav');
    expect(await within(nav).findByText('Joint')).toBeInTheDocument();
    expect(within(nav).getByText('No pots.')).toBeInTheDocument();
    expect(within(nav).getByText(/Couldn’t read the pots: Monzo needs you/)).toBeInTheDocument();
  });

  it('leaves out the pots of an account that’s hidden or closed', async () => {
    const pots = (accountId: string, name: string) => ({
      accountId,
      accountName: accountId,
      pots: [{ id: name, name, balance: 100 }],
      error: null,
    });
    mockApi({
      'GET /api/accounts': [
        account(),
        account({ id: 'hidden', name: 'Hidden', hidden: true }),
        account({ id: 'closed', name: 'Closed', closed: true }),
      ],
      'GET /api/pots/all': {
        accounts: [pots('acc-1', 'Shown pot'), pots('hidden', 'Hidden pot'), pots('closed', 'Closed pot')],
        hiddenPotIds: [],
      },
    });
    renderApp('/data');
    const nav = await screen.findByTestId('pots-nav');
    expect(await within(nav).findByText('Shown pot')).toBeInTheDocument();
    expect(within(nav).queryByText('Hidden pot')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Closed pot')).not.toBeInTheDocument();
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();
  });

  it('opens a pot, with what it holds and the money moved in and out', async () => {
    const holiday = { id: 'holiday', name: 'Holiday', balance: 50000 };
    const api = mockApi({
      'GET /api/transactions': {
        items: [
          {
            id: 't1',
            accountId: 'acc-1',
            date: '2026-12-09',
            amount: -1500,
            payee: 'Water Co',
            memo: '',
            note: '',
            tags: [],
            categoryId: null,
            source: 'bank',
            recurringId: null,
            splits: [],
            transferAccountId: null,
          },
        ],
        nextCursor: null,
      },
      'GET /api/accounts': [account()],
      'GET /api/categories': {
        groups: [{ ...groups[0], potId: 'holiday' }],
        categories: [{ ...categories[0], potId: 'holiday' }, categories[1]],
      },
      'GET /api/pots/all': { accounts: [{ accountId: 'acc-1', accountName: 'Current', pots: [holiday], error: null }], hiddenPotIds: [] },
      'GET /api/accounts/acc-1/pots/holiday': {
        pot: holiday,
        movements: [
          { id: 'm2', date: '2026-12-10', amount: -2500 },
          { id: 'm1', date: '2026-12-01', amount: 52500 },
        ],
      },
    });
    const { user } = renderApp('/data');
    await user.click(await within(await screen.findByTestId('pots-nav')).findByText('Holiday'));
    expect(await screen.findByRole('heading', { name: 'Holiday' })).toBeInTheDocument();
    expect(screen.getByTestId('pot-balance')).toHaveTextContent('£500.00');
    expect(await screen.findByText(/Holds the money budgeted for Fun, Games\./)).toBeInTheDocument();
    const rows = within(screen.getByRole('table', { name: 'Money moved in and out' }))
      .getAllByRole('row')
      .slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(['10 Dec 2026Out of the pot-£25.00', '1 Dec 2026Into the pot£525.00']);
    // Bills paid from the pot, to categorise like any other transaction.
    expect(await screen.findByTestId('transaction-Water Co')).toBeInTheDocument();
    expect(api.sent('GET', '/api/transactions').at(-1)?.query.get('potId')).toBe('holiday');
  });

  it('says when a pot has no moves, holds nothing in the budget, or can’t be read', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/pots/all': { accounts: [], hiddenPotIds: [] },
      'GET /api/accounts/acc-1/pots/quiet': { pot: { id: 'quiet', name: 'Quiet', balance: 0 }, movements: [] },
      'GET /api/transactions': { items: [], nextCursor: null },
      'GET /api/accounts/acc-1/pots/gone': { status: 404, body: { error: 'Pot gone not found' } },
    });
    const { unmount } = renderApp('/pots/acc-1/quiet');
    expect(await screen.findByText('No money moved in or out in the last 90 days.')).toBeInTheDocument();
    expect(screen.getByText(/No part of the budget is kept in this pot\./)).toBeInTheDocument();
    expect(await screen.findByText('Nothing has been paid from or into this pot yet.')).toBeInTheDocument();
    unmount();
    renderApp('/pots/acc-1/gone');
    expect(await screen.findByText('Pot gone not found')).toBeInTheDocument();
  });

  it('leaves the heading out without an account that has pots', async () => {
    mockApi({ 'GET /api/accounts': [account()], 'GET /api/pots/all': { accounts: [], hiddenPotIds: [] } });
    renderApp('/data');
    await screen.findByText('Current');
    expect(screen.queryByTestId('pots-nav')).not.toBeInTheDocument();
  });

  it('says why the pots couldn’t load, rather than leaving them out', async () => {
    mockApi({ 'GET /api/accounts': [account()], 'GET /api/pots/all': { status: 500, body: { error: 'Monzo is down' } } });
    renderApp('/data');
    expect(await screen.findByText('Couldn’t load the pots: Monzo is down')).toBeInTheDocument();
  });
});

describe('spending report', () => {
  it('puts categories under their groups in budget order, with what has no group last', () => {
    const row = (categoryId: string | null) => ({ categoryId, amounts: [1], total: 1 });
    expect(
      arrange([row('games'), row(null), row('water'), row('gone'), row('rent')], groups, categories).map((section) => [
        section.name,
        section.rows.map((item) => item.name),
      ]),
    ).toEqual([
      ['Bills', ['Rent', 'Water']],
      ['Fun', ['Games']],
      ['Other', ['Uncategorised', 'A deleted category']],
    ]);
    expect(arrange([], groups, categories)).toEqual([]);
    expect(shortMonth('2026-12')).toBe('Dec 26');
  });

  it('shows spending by category and month, with totals and averages, over the months chosen', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups, categories },
      'GET /api/reports/spending': ({ query }: { query: URLSearchParams }) => ({
        months: [query.get('from'), query.get('to')],
        rows: [
          { categoryId: 'rent', amounts: [100000, 100000], total: 200000 },
          { categoryId: 'games', amounts: [0, 3000], total: 3000 },
        ],
      }),
    });
    const { user } = renderApp('/reports');
    const table = await screen.findByRole('table', { name: 'Spending by category and month' });
    const { from, to } = reportMonths();
    expect(api.sent('GET', '/api/reports/spending')[0]?.query.toString()).toBe(`from=${from}&to=${to}`);
    const cells = (testId: string) =>
      within(within(table).getByTestId(testId))
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
    expect(cells('group-Bills')).toEqual(['Bills', '£1,000.00', '£1,000.00', '£2,000.00', '£1,000.00']);
    expect(cells('row-Games')).toEqual(['Games', '–', '£30.00', '£30.00', '£15.00']);
    expect(
      within(within(table).getByTestId('row-total'))
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['£1,000.00', '£1,030.00', '£2,030.00', '£1,015.00']);

    await user.click(screen.getByRole('radio', { name: '6 months' }).closest('label')!);
    await waitFor(() => expect(api.sent('GET', '/api/reports/spending').at(-1)?.query.get('from')).toBe(reportMonths(6).from));
    await user.click(screen.getByRole('tab', { name: 'Spending by category' }));
    expect(screen.getByRole('tab', { name: 'Spending by category' })).toHaveAttribute('aria-selected', 'true');
  });

  it('says when nothing was spent, and when the report fails', async () => {
    let fail = false;
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/spending': () =>
        fail ? { status: 400, body: { error: 'A report covers at most 60 months' } } : { months: ['2026-12'], rows: [] },
    });
    const { user } = renderApp('/reports?tab=spending');
    expect(await screen.findByText('No spending in these months.')).toBeInTheDocument();
    fail = true;
    await user.click(screen.getByRole('radio', { name: '24 months' }).closest('label')!);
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
      'GET /api/accounts': [account()],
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
    expect(screen.getByText(/Pending card payments aren’t in the account’s balance/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sort by payee' }));
    await waitFor(() => expect(screen.queryByTestId('pending-Coffee Cart')).not.toBeInTheDocument());
    unmount();

    renderApp('/transactions?accountId=acc-1');
    // The running balance carries on from the newest settled transaction.
    expect(within(await screen.findByTestId('pending-Coffee Cart')).getByTestId('balance')).toHaveTextContent('£6.50');
    await waitFor(() => expect(api.sent('GET', '/api/pending').some((request) => request.query.get('accountId') === 'acc-1')).toBe(true));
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
    // Scheduled transactions they match are shown, as on settled ones.
    expect(await within(screen.getByTestId('pending-Bus')).findByText('Bus pass')).toBeInTheDocument();
    expect(within(screen.getByTestId('pending-Gym')).getByText('Recurring')).toBeInTheDocument();
    await user.click(within(row).getByLabelText('Category for pending Coffee Cart', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Games' }));
    await waitFor(() =>
      expect(api.sent('PUT', '/api/pending/acc-1/p1')[0]?.body).toEqual({ categoryId: 'games', transferAccountId: null }),
    );
    await waitFor(() => expect(within(row).getByLabelText('Category for pending Coffee Cart', { selector: 'input' })).toHaveValue('Games'));
    // There's no splitting until it settles.
    await user.click(within(row).getByLabelText('Category for pending Coffee Cart', { selector: 'input' }));
    expect(screen.queryByRole('option', { name: /Split/ })).not.toBeInTheDocument();
  }, 20_000);

  it('leaves their balance blank until the settled ones have one', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/pending': [pendingPayment, { ...pendingPayment, importId: 'p0', date: '2026-12-15', amount: -100, payee: 'Bus' }],
      'GET /api/transactions': page([]),
    });
    renderApp('/transactions?accountId=acc-1');
    expect(within(await screen.findByTestId('pending-Coffee Cart')).getByTestId('balance')).toHaveTextContent('');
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
