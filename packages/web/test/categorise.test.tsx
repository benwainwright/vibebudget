import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { spendCashInBudget } from '#src/budget/spend-cash-in-budget.ts';
import { spendInBudget } from '#src/budget/spend-in-budget.ts';
import { account, emptyBudget, mockApi, renderApp, transaction } from './support/harness.tsx';

const line = ({ id, name, available, extra = {} }: { id: string; name: string; available: number; extra?: Record<string, unknown> }) => ({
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

const LINES = [
  line({ id: 'rent', name: 'Rent', available: 60_000 }),
  line({ id: 'energy', name: 'Energy', available: 9000 }),
  line({ id: 'food', name: 'Food', available: 6000 }),
  line({ id: 'fun', name: 'Fun', available: 500 }),
  line({ id: 'old', name: 'Old', available: 100, extra: { hidden: true } }),
];

const budget = (readyToAssign: number) => ({
  ...emptyBudget('2026-12'),
  readyToAssign,
  groups: [
    { id: 'g1', name: 'Bills', assigned: 0, activity: 0, available: 0, categories: LINES.slice(0, 2) },
    { id: 'g2', name: 'Spending', assigned: 0, activity: 0, available: 0, categories: LINES.slice(2) },
  ],
});

const toDo = ({ key, payee, amount, extra = {} }: { key: string; payee: string; amount: number; extra?: Record<string, unknown> }) => ({
  key,
  accountId: 'acc-1',
  pending: false,
  date: '2026-12-03',
  amount,
  payee,
  memo: '',
  ...extra,
});

const bill = ({ name, date, amount }: { name: string; date: string; amount: number }) => ({
  recurringId: name,
  name,
  date,
  amount: -amount,
  status: 'due' as const,
});

const due = (categoryId: string, ...payments: ReturnType<typeof bill>[]) => ({
  categoryId,
  needed: payments.reduce((sum, payment) => sum - payment.amount, 0),
  payments,
});

afterEach(() => {
  vi.useRealTimers();
});

function setup({
  items,
  dues = [],
  recent = items,
}: {
  items: ReturnType<typeof toDo>[];
  dues?: unknown[];
  recent?: { key: string; accountId: string; pending: boolean; date: string; amount: number; payee: string; memo: string }[];
}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  const state = { items: [...items], done: new Set<string>() };
  const done = (key: string) => {
    state.items = state.items.filter((item) => item.key !== key);
    state.done.add(key);
    return {};
  };
  return mockApi({
    'GET /api/accounts': [
      account({ id: 'acc-1', name: 'Current' }),
      account({ id: 'house', name: 'House', onBudget: false }),
      account({ id: 'cash', name: 'Cash', type: 'cash' }),
    ],
    'GET /api/budget/2026-12': budget(1000),
    'GET /api/dashboard': () => ({
      period: { from: '2026-11-28', to: '2026-12-27', fromPay: true },
      billsAtRisk: [],
      billsDue: dues,
      upcoming: [],
      toCategorise: state.items,
      recent: recent.map(({ key, ...item }) => transaction({ ...item, id: key, categoryId: state.done.has(key) ? 'food' : null })),
      month: '2026-12',
    }),
    'GET /api/categories': { groups: [], categories: [{ id: 'food', groupId: 'g2', name: 'Food', sortOrder: 0 }] },
    ...Object.fromEntries([...items, ...recent].map((item) => [`PATCH /api/transactions/${item.key}`, () => done(item.key)])),
    'GET /api/settings/dashboard': { order: ['uncategorised'], hidden: [], categories: [] },
  });
}

const options = () =>
  within(screen.getByRole('list', { name: 'Put it in' }))
    .getAllByRole('button')
    .map((button) => button.textContent.split(',', 1)[0]);

describe('categorising from the home page', () => {
  it('opens a transaction from its row, shows each category’s balance and bills, and moves on to the next', async () => {
    const api = setup({
      items: [
        toDo({ key: 't1', payee: 'Octopus', amount: -4000, extra: { memo: 'Direct debit' } }),
        toDo({ key: 't2', payee: 'Tesco', amount: -1500 }),
        toDo({ key: 't3', payee: 'Cinema', amount: -800 }),
      ],
      dues: [
        due(
          'energy',
          bill({ name: 'Water', date: '2026-12-18', amount: 3000 }),
          bill({ name: 'Council tax', date: '2026-12-20', amount: 2000 }),
        ),
        due('rent', bill({ name: 'Landlord', date: '2026-12-27', amount: 50_000 })),
      ],
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Choose category for Octopus' }));
    expect(await screen.findByRole('heading', { name: 'Categorise Octopus' })).toBeInTheDocument();
    const item = screen.getByTestId('categorise-item');
    expect(item).toHaveTextContent('1 of 3');
    expect(item).toHaveTextContent('Current');
    expect(item).toHaveTextContent('Direct debit');
    expect(within(item).queryByText('Pending')).not.toBeInTheDocument();
    expect(options()).toEqual(['Put it in Rent', 'Put it in Energy', 'Put it in Food', 'Put it in Fun', 'Put it in Old']);
    expect(within(screen.getByTestId('option-Energy')).getByText(/Its £50.00 of bills stay covered/)).toBeInTheDocument();
    expect(within(screen.getByTestId('option-Rent')).getByText(/£60.00 is spare/)).toBeInTheDocument();
    expect(within(screen.getByTestId('option-Food')).getByText('£20.00 left after this')).toBeInTheDocument();
    expect(within(screen.getByTestId('option-Fun')).getByText(/Would be £35.00 overspent/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Put it in Fun\b/ })).toHaveClass('picker-option-risk');
    expect(screen.getByRole('link', { name: /Split it/ })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = none and month = 2026-12')}`,
    );

    await user.click(screen.getByRole('button', { name: /^Put it in Energy\b/ }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({ categoryId: 'energy', transferAccountId: null });
    });
    expect(await screen.findByText('Put Octopus in Energy')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Categorise Tesco' })).toBeInTheDocument();
  });

  it('warns when spending in a category leaves its bills short', async () => {
    setup({
      items: [toDo({ key: 't1', payee: 'Big shop', amount: -5000 })],
      dues: [
        due(
          'energy',
          bill({ name: 'Water', date: '2026-12-18', amount: 3000 }),
          bill({ name: 'Council tax', date: '2026-12-20', amount: 2000 }),
        ),
      ],
    });
    renderApp('/categorise/t1');
    const energy = await screen.findByTestId('option-Energy');
    expect(within(energy).getByText(/Puts Council tax at risk, due 20 Dec: its bills would be £10.00 short/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Put it in Energy\b/ })).toHaveClass('picker-option-risk');
  });

  it('offers Ready to Assign for money in, finds a category by name, and goes home after the last', async () => {
    const api = setup({
      items: [toDo({ key: 'p1', payee: 'Refund', amount: 2500, extra: { pending: true, date: '2026-12-13' } })],
    });
    const { user } = renderApp('/categorise/p1');
    expect(await screen.findByRole('heading', { name: 'Categorise Refund' })).toBeInTheDocument();
    expect(within(screen.getByTestId('categorise-item')).getByText('Pending')).toBeInTheDocument();
    expect(options()[0]).toBe('Put it in Ready to Assign');
    expect(within(screen.getByTestId('option-Ready to Assign')).getByText('£35.00 left after this')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip this one' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Split it/ })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = none and month = 2026-12')}`,
    );

    const find = screen.getByLabelText('Search categories');
    await user.type(find, 'nothing');
    expect(screen.getByText('No categories match “nothing”.')).toBeInTheDocument();
    await user.clear(find);
    await user.type(find, 'fo');
    expect(options()).toEqual(['Put it in Food']);
    await user.click(screen.getByRole('button', { name: /^Put it in Food\b/ }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/p1')[0]?.body).toEqual({ categoryId: 'food', transferAccountId: null });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('skips round to the first, and opens the first when none is named or that one is done', async () => {
    setup({ items: [toDo({ key: 't1', payee: 'Octopus', amount: -4000 }), toDo({ key: 't2', payee: 'Tesco', amount: -1500 })] });
    const { user, unmount } = renderApp('/categorise/t2');
    expect(await screen.findByRole('heading', { name: 'Categorise Tesco' })).toBeInTheDocument();
    expect(screen.getByTestId('categorise-item')).toHaveTextContent('2 of 2');
    await user.click(screen.getByRole('button', { name: 'Skip this one' }));
    expect(await screen.findByRole('heading', { name: 'Categorise Octopus' })).toBeInTheDocument();
    unmount();
    renderApp('/categorise/gone');
    expect(await screen.findByRole('heading', { name: 'Categorise Octopus' })).toBeInTheDocument();
  });

  it('takes in recent ones that aren’t among those to do, then goes round to those', async () => {
    const old = toDo({ key: 'old', payee: 'Hotel', amount: -2500, extra: { date: '2026-11-28' } });
    const tesco = toDo({ key: 't2', payee: 'Tesco', amount: -1500 });
    const api = setup({ items: [tesco], dues: [], recent: [tesco, old] });
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Choose category for Hotel' }));
    expect(await screen.findByRole('heading', { name: 'Categorise Hotel' })).toBeInTheDocument();
    expect(screen.getByTestId('categorise-item')).toHaveTextContent('2 of 2');
    expect(screen.getByRole('link', { name: /Split it/ })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = none and month = 2026-11')}`,
    );
    await user.click(await screen.findByRole('button', { name: /^Put it in Food\b/ }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/old')[0]?.body).toEqual({ categoryId: 'food', transferAccountId: null });
    });
    expect(await screen.findByRole('heading', { name: 'Categorise Tesco' })).toBeInTheDocument();
    await waitFor(() => {
      expect(within(screen.getByTestId('recent-Hotel')).getByText('Food')).toBeInTheDocument();
    });
  });

  it('counts one from an earlier month against that month, not this one', async () => {
    const hotel = toDo({ key: 'old', payee: 'Hotel', amount: -2500, extra: { date: '2026-11-28' } });
    const tesco = toDo({ key: 't2', payee: 'Tesco', amount: -1500 });
    setup({ items: [hotel, tesco] });
    const { user } = renderApp('/categorise/old');
    expect(within(await screen.findByTestId('option-Food')).getByText('£35.00 left after this')).toBeInTheDocument();
    const dashboard = Promise.withResolvers<never>();
    const answer = globalThis.fetch;
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
      (init?.method ?? 'GET') === 'GET' ? dashboard.promise : answer(input, init),
    );
    await user.click(screen.getByRole('button', { name: /^Put it in Food\b/ }));
    expect(await screen.findByRole('heading', { name: 'Categorise Tesco' })).toBeInTheDocument();
    expect(within(screen.getByTestId('option-Food')).getByText('£45.00 left after this')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('counts nothing against the budget for one in an account off it, and opens a pending one too', async () => {
    const boiler = toDo({ key: 'b1', payee: 'Boiler', amount: -7000, extra: { accountId: 'house' } });
    const hire = toDo({ key: 'p9', payee: 'Skip hire', amount: -100, extra: { accountId: 'house', pending: true } });
    setup({ items: [], dues: [], recent: [boiler, hire] });
    const { user } = renderApp('/categorise/b1');
    expect(within(await screen.findByTestId('option-Food')).getByText('£60.00 left after this')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Put it in Food\b/ }));
    expect(await screen.findByRole('heading', { name: 'Categorise Skip hire' })).toBeInTheDocument();
    expect(within(screen.getByTestId('categorise-item')).getByText('Pending')).toBeInTheDocument();
  });

  it('counts a payment in cash as activity, but not against what’s available', async () => {
    setup({ items: [toDo({ key: 'k1', payee: 'Kiosk', amount: -450, extra: { accountId: 'cash' } })] });
    const { user } = renderApp('/categorise/k1');
    expect(within(await screen.findByTestId('option-Food')).getByText('£60.00 left after this')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Put it in Food\b/ }));
    expect(await screen.findByText('Put Kiosk in Food')).toBeInTheDocument();
  });

  it('says when everything has a category', async () => {
    setup({ items: [] });
    const { user } = renderApp('/categorise');
    expect(await screen.findByText('Every transaction has a category.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go to Home' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('shows what went wrong', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/dashboard': { status: 500, body: { error: 'Dashboard broke' } },
      'GET /api/budget/2026-12': budget(0),
    });
    renderApp('/categorise');
    const panel = await screen.findByRole('dialog');
    expect(await within(panel).findByText('Couldn’t load your budget', {}, { timeout: 5000 })).toBeInTheDocument();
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
    const panel = await screen.findByRole('dialog', {}, { timeout: 5000 });
    expect(await within(panel).findByText('Couldn’t load your budget', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('spendCashInBudget', () => {
  it('adds to what a category has paid in cash, and leaves the rest alone', () => {
    const before = budget(1000);
    const once = spendCashInBudget({ budget: before, categoryId: 'food', amount: -500 });
    const twice = spendCashInBudget({ budget: once, categoryId: 'food', amount: -100 });
    expect(twice.groups[1]?.categories[0]).toMatchObject({ available: 6000, activity: 0, cashActivity: -600 });
    expect(twice.groups[0]?.categories[0]).toBe(before.groups[0]?.categories[0]);
    expect(twice.readyToAssign).toBe(1000);
  });
});

describe('spendInBudget', () => {
  it('adds to a category’s spending, or to Ready to Assign for income', () => {
    const before = budget(1000);
    const spent = spendInBudget({ budget: before, categoryId: 'food', amount: -500 });
    expect(spent.groups[1]?.categories[0]).toMatchObject({ available: 5500, activity: -500 });
    expect(spent.groups[0]?.categories[0]).toBe(before.groups[0]?.categories[0]);
    expect(spendInBudget({ budget: before, categoryId: 'income', amount: 700 }).readyToAssign).toBe(1700);
  });
});
