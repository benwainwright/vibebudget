import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { spendInBudget } from '../src/pages/CategorisePage.tsx';
import { account, emptyBudget, mockApi, pendingPayment, renderApp, transaction } from './harness.tsx';

const line = (id: string, name: string, available: number, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  hidden: false,
  target: null,
  targetSetHere: false,
  targetSnoozed: false,
  targetFunded: 0,
  targetRule: null,
  scheduled: [],
  billsShort: 0,
  assigned: Math.max(available, 0),
  activity: Math.min(available, 0),
  available,
  ...extra,
});

const budget = (readyToAssign: number, lines: ReturnType<typeof line>[]) => ({
  ...emptyBudget('2026-12'),
  readyToAssign,
  groups: [
    { id: 'g1', name: 'Bills', assigned: 0, activity: 0, available: 0, categories: lines.slice(0, 2) },
    { id: 'g2', name: 'Spending', assigned: 0, activity: 0, available: 0, categories: lines.slice(2) },
  ],
});

const toDo = (key: string, payee: string, amount: number, extra: Record<string, unknown> = {}) => ({
  key,
  accountId: 'acc-1',
  importId: null,
  date: '2026-12-03',
  amount,
  payee,
  memo: '',
  ...extra,
});

const bill = (name: string, date: string, amount: number) => ({ recurringId: name, name, date, amount: -amount, status: 'due' as const });

const due = (categoryId: string, ...payments: ReturnType<typeof bill>[]) => ({
  categoryId,
  needed: payments.reduce((sum, payment) => sum - payment.amount, 0),
  payments,
});

const LINES = [
  line('rent', 'Rent', 60000),
  line('energy', 'Energy', 9000),
  line('food', 'Food', 6000),
  line('fun', 'Fun', 500),
  line('old', 'Old', 100, { hidden: true }),
];

afterEach(() => {
  vi.useRealTimers();
});

function setup(items: ReturnType<typeof toDo>[], dues: unknown[] = [], recent = items) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  // Each one categorised leaves the list, as the server's would.
  const state = { items: [...items], done: new Set<string>() };
  const done = (key: string) => {
    state.items = state.items.filter((item) => item.key !== key);
    state.done.add(key);
    return {};
  };
  return mockApi({
    'GET /api/accounts': [account({ id: 'acc-1', name: 'Current' }), account({ id: 'house', name: 'House', onBudget: false })],
    'GET /api/budget/2026-12': budget(1000, LINES),
    'GET /api/dashboard': () => ({
      period: { from: '2026-11-28', to: '2026-12-27', fromPay: true },
      billsAtRisk: [],
      billsDue: dues,
      upcoming: [],
      toCategorise: state.items,
      recent: recent.map(({ key, importId, ...item }) => {
        const categoryId = state.done.has(key) ? 'food' : null;
        return importId === null ? transaction({ ...item, id: key, categoryId }) : pendingPayment({ ...item, importId, categoryId });
      }),
      month: '2026-12',
    }),
    'GET /api/categories': { groups: [], categories: [{ id: 'food', groupId: 'g2', name: 'Food', sortOrder: 0 }] },
    ...Object.fromEntries(
      [...items, ...recent].map((item) => [
        item.importId === null ? `PATCH /api/transactions/${item.key}` : `PUT /api/pending/${item.accountId}/${item.importId}`,
        () => done(item.key),
      ]),
    ),
    'GET /api/settings/dashboard': { order: ['uncategorised'], hidden: [], categories: [] },
  });
}

const options = () =>
  within(screen.getByRole('list', { name: 'Put it in' }))
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label'));

describe('categorising from the home page', () => {
  it('opens a transaction from its row, shows each category’s balance and bills, and moves on to the next', async () => {
    const api = setup(
      [toDo('t1', 'Octopus', -4000, { memo: 'Direct debit' }), toDo('t2', 'Tesco', -1500), toDo('t3', 'Cinema', -800)],
      [
        due('energy', bill('Water', '2026-12-18', 3000), bill('Council tax', '2026-12-20', 2000)),
        due('rent', bill('Landlord', '2026-12-27', 50000)),
      ],
    );
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Categorise Octopus' }));
    expect(await screen.findByRole('heading', { name: 'Categorise Octopus' })).toBeInTheDocument();
    const item = screen.getByTestId('categorise-item');
    expect(item).toHaveTextContent('1 of 3');
    expect(item).toHaveTextContent('Current');
    expect(item).toHaveTextContent('Direct debit');
    expect(within(item).queryByText('Pending')).not.toBeInTheDocument();
    // Spending, so no Ready to Assign. Hidden ones are offered too.
    expect(options()).toEqual(['Put it in Rent', 'Put it in Energy', 'Put it in Food', 'Put it in Fun', 'Put it in Old']);
    // £90 less £40 leaves £50 for £50 of bills: still paid.
    expect(within(screen.getByTestId('option-Energy')).getByText(/Its £50.00 of bills stay covered/)).toBeInTheDocument();
    // £600 less £40 leaves £560 against £500 of rent.
    expect(within(screen.getByTestId('option-Rent')).getByText(/£60.00 is spare/)).toBeInTheDocument();
    // Food has no bills: what it would have left.
    expect(within(screen.getByTestId('option-Food')).getByText('£20.00 left after this')).toBeInTheDocument();
    expect(within(screen.getByTestId('option-Fun')).getByText(/Would be £35.00 overspent/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Put it in Fun' })).toHaveClass('picker-option-risk');
    expect(screen.getByRole('link', { name: /Split it/ })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = none and month = 2026-12')}`,
    );

    await user.click(screen.getByRole('button', { name: 'Put it in Energy' }));
    await waitFor(() =>
      expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({ categoryId: 'energy', transferAccountId: null }),
    );
    expect(await screen.findByText('Put Octopus in Energy')).toBeInTheDocument();
    // On to the next.
    expect(await screen.findByRole('heading', { name: 'Categorise Tesco' })).toBeInTheDocument();
  });

  it('warns when spending in a category leaves its bills short', async () => {
    setup([toDo('t1', 'Big shop', -5000)], [due('energy', bill('Water', '2026-12-18', 3000), bill('Council tax', '2026-12-20', 2000))]);
    renderApp('/categorise/t1');
    const energy = await screen.findByTestId('option-Energy');
    expect(within(energy).getByText(/Puts Council tax at risk, due 20 Dec 2026: its bills would be £10.00 short/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Put it in Energy' })).toHaveClass('picker-option-risk');
  });

  it('offers Ready to Assign for money in, finds a category by name, and goes home after the last', async () => {
    const api = setup([toDo('pending:acc-1:p1', 'Refund', 2500, { importId: 'p1', date: '2026-12-13' })]);
    const { user } = renderApp(`/categorise/${encodeURIComponent('pending:acc-1:p1')}`);
    expect(await screen.findByRole('heading', { name: 'Categorise Refund' })).toBeInTheDocument();
    expect(within(screen.getByTestId('categorise-item')).getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText(/once this settles/)).toBeInTheDocument();
    expect(options()[0]).toBe('Put it in Ready to Assign');
    expect(within(screen.getByTestId('option-Ready to Assign')).getByText('£35.00 left after this')).toBeInTheDocument();
    // Only the last, so nothing to skip to.
    expect(screen.queryByRole('button', { name: 'Skip this one' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Split it/ })).toHaveAttribute('href', '/transactions');

    const find = screen.getByLabelText('Find a category');
    await user.type(find, 'nothing');
    expect(screen.getByText('No category is called “nothing”.')).toBeInTheDocument();
    await user.clear(find);
    await user.type(find, 'fo');
    expect(options()).toEqual(['Put it in Food']);
    await user.click(screen.getByRole('button', { name: 'Put it in Food' }));
    await waitFor(() => expect(api.sent('PUT', '/api/pending/acc-1/p1')[0]?.body).toEqual({ categoryId: 'food', transferAccountId: null }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('skips round to the first, and opens the first when none is named or that one is done', async () => {
    setup([toDo('t1', 'Octopus', -4000), toDo('t2', 'Tesco', -1500)]);
    const { user, unmount } = renderApp('/categorise/t2');
    expect(await screen.findByRole('heading', { name: 'Categorise Tesco' })).toBeInTheDocument();
    expect(screen.getByTestId('categorise-item')).toHaveTextContent('2 of 2');
    await user.click(screen.getByRole('button', { name: 'Skip this one' }));
    expect(await screen.findByRole('heading', { name: 'Categorise Octopus' })).toBeInTheDocument();
    unmount();
    renderApp('/categorise/gone');
    expect(await screen.findByRole('heading', { name: 'Categorise Octopus' })).toBeInTheDocument();
  });

  it('opens a recent one that isn’t among those to do, then goes on to them', async () => {
    const old = toDo('old', 'Hotel', -2500, { date: '2026-11-28' });
    const tesco = toDo('t2', 'Tesco', -1500);
    const api = setup([tesco], [], [tesco, old]);
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Categorise Hotel' }));
    expect(await screen.findByRole('heading', { name: 'Categorise Hotel' })).toBeInTheDocument();
    expect(screen.getByTestId('categorise-item')).toHaveTextContent('1 of 2');
    // Found in Transactions by its own month.
    expect(screen.getByRole('link', { name: /Split it/ })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = none and month = 2026-11')}`,
    );
    await user.click(await screen.findByRole('button', { name: 'Put it in Food' }));
    await waitFor(() =>
      expect(api.sent('PATCH', '/api/transactions/old')[0]?.body).toEqual({ categoryId: 'food', transferAccountId: null }),
    );
    expect(await screen.findByRole('heading', { name: 'Categorise Tesco' })).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByTestId('recent-Hotel')).getByText('Food')).toBeInTheDocument());
  });

  it('counts nothing against the budget for one in an account off it, and opens a pending one too', async () => {
    const boiler = toDo('b1', 'Boiler', -7000, { accountId: 'house' });
    const hire = toDo('pending:house:p9', 'Skip hire', -100, { accountId: 'house', importId: 'p9' });
    setup([], [], [boiler, hire]);
    const { user, unmount } = renderApp('/categorise/b1');
    expect(within(await screen.findByTestId('option-Food')).getByText('£60.00 left after this')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Put it in Food' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    unmount();
    renderApp(`/categorise/${encodeURIComponent('pending:house:p9')}`);
    expect(within(await screen.findByTestId('categorise-item')).getByText('Pending')).toBeInTheDocument();
  });

  it('says when everything has a category', async () => {
    setup([]);
    const { user } = renderApp('/categorise');
    expect(await screen.findByText('Every transaction has a category.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Home' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows what went wrong', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/dashboard': { status: 500, body: { error: 'Dashboard broke' } },
      'GET /api/budget/2026-12': budget(0, LINES),
    });
    renderApp('/categorise');
    expect(await screen.findByText('Dashboard broke', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('shows when the budget can’t be read', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    mockApi({
      'GET /api/accounts': [],
      'GET /api/dashboard': { period: {}, billsAtRisk: [], billsDue: [], upcoming: [], toCategorise: [], recent: [], month: '2026-12' },
      'GET /api/budget/2026-12': { status: 500, body: { error: 'Budget broke' } },
    });
    renderApp('/categorise');
    expect(await screen.findByText('Budget broke', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('spendInBudget', () => {
  it('adds to a category’s spending, or to Ready to Assign for income', () => {
    const before = budget(1000, LINES);
    const spent = spendInBudget(before, 'food', -500);
    expect(spent.groups[1]?.categories[0]).toMatchObject({ available: 5500, activity: -500 });
    expect(spent.groups[0]?.categories[0]).toBe(before.groups[0]?.categories[0]);
    expect(spendInBudget(before, 'income', 700).readyToAssign).toBe(1700);
  });
});
