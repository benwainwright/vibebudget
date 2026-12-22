import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { billRisk } from '../src/pages/CoverPage.tsx';
import { emptyBudget, mockApi, renderApp } from './harness.tsx';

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
    { id: 'g1', name: 'Spending', assigned: 0, activity: 0, available: 0, categories: lines.slice(0, 3) },
    { id: 'g2', name: 'Fun', assigned: 0, activity: 0, available: 0, categories: lines.slice(3) },
  ],
});

const dashboard = (billsAtRisk: unknown[] = [], billsDue: unknown[] = []) => ({
  period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
  billsAtRisk,
  billsDue,
  upcoming: [],
  toCategorise: [],
  month: '2026-12',
});

const risk = (categoryId: string, name: string, available: number, needed: number) => ({
  categoryId,
  name,
  available,
  needed,
  short: needed - Math.max(available, 0),
  payments: [{ recurringId: 'r1', name: 'Bill', date: '2026-12-20', amount: -needed, status: 'due' }],
});

afterEach(() => {
  vi.useRealTimers();
});

const bill = (name: string, date: string, amount: number) => ({ recurringId: name, name, date, amount: -amount, status: 'due' as const });

const due = (categoryId: string, ...payments: ReturnType<typeof bill>[]) => ({
  categoryId,
  needed: payments.reduce((sum, payment) => sum - payment.amount, 0),
  payments,
});

function setup(readyToAssign: number, lines: ReturnType<typeof line>[], risks: unknown[] = [], dues: unknown[] = []) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  // Moves change what the budget says next time, as the server's would.
  const state = { readyToAssign, lines: lines.map((one) => ({ ...one })) };
  return mockApi({
    'GET /api/accounts': [],
    'GET /api/budget/2026-12': () => budget(state.readyToAssign, state.lines),
    'GET /api/dashboard': dashboard(risks, dues),
    'POST /api/budget/2026-12/move': ({ body }: { body: { fromCategoryId: string; toCategoryId: string; amount: number } }) => {
      for (const one of state.lines) {
        if (one.id === body.fromCategoryId) one.available -= body.amount;
        if (one.id === body.toCategoryId) one.available += body.amount;
      }
      if (body.fromCategoryId === 'income') state.readyToAssign -= body.amount;
      return { ok: true };
    },
    'GET /api/settings/dashboard': { order: ['overspent', 'bills'], hidden: [], categories: [] },
  });
}

describe('covering a category from the home page', () => {
  it('opens from an overspent category, and covers it in one tap from a category with enough', async () => {
    const api = setup(0, [
      line('food', 'Food', -1500),
      line('rent', 'Rent', 20000),
      line('gone', 'Gone', 9000, { hidden: true }),
      line('fun', 'Fun', 1000),
      line('none', 'None', 0),
    ]);
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Cover Food' }));
    expect(await screen.findByRole('heading', { name: 'Cover Food' })).toBeInTheDocument();
    expect(screen.getByTestId('cover-need')).toHaveTextContent('Food has spent £15.00 more than it had.');
    expect(screen.getByLabelText('Amount to move')).toHaveValue('15.00');
    // Only categories with money to give, hidden ones too, in their groups.
    const list = screen.getByRole('list', { name: 'Take it from' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Take it from Rent', 'Take it from Gone', 'Take it from Fun']);
    expect(within(list).getByText('Spending')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Take it from Rent' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/budget/2026-12/move')[0]?.body).toEqual({ fromCategoryId: 'rent', toCategoryId: 'food', amount: 1500 }),
    );
    expect(await screen.findByText('Moved £15.00 from Rent to Food')).toBeInTheDocument();
    // Covered, so back home.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });

  it('takes what a category has when it has less, and stays until it’s covered', async () => {
    const api = setup(500, [line('food', 'Food', -1500), line('fun', 'Fun', 1000)]);
    const { user } = renderApp('/cover/food');
    await user.click(await screen.findByRole('button', { name: 'Take it from Fun' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/budget/2026-12/move')[0]?.body).toMatchObject({ fromCategoryId: 'fun', amount: 1000 }),
    );
    // £5 still to go, from Ready to Assign.
    expect(await screen.findByTestId('cover-need')).toHaveTextContent('Food has spent £5.00 more than it had.');
    const amount = screen.getByLabelText('Amount to move');
    expect(amount).toHaveValue('5.00');
    // Something that isn't an amount can't be moved.
    await user.clear(amount);
    await user.type(amount, 'lots');
    expect(screen.getByRole('button', { name: 'Take it from Ready to Assign' })).toBeDisabled();
    await user.clear(amount);
    await user.type(amount, '2');
    await user.click(screen.getByRole('button', { name: 'Take it from Ready to Assign' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/budget/2026-12/move')[1]?.body).toEqual({
        fromCategoryId: 'income',
        toCategoryId: 'food',
        amount: 200,
      }),
    );
    expect(screen.getByRole('heading', { name: 'Cover Food' })).toBeInTheDocument();
  });

  it('funds a bill at risk, from the home page, for what its bills still need', async () => {
    setup(
      0,
      [line('rent', 'Rent', 2000), line('car', 'Car', -500), line('fun', 'Fun', 100000)],
      [risk('rent', 'Rent', 2000, 50000), risk('car', 'Car', -500, 1000)],
    );
    const { user, unmount } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Fund Rent' }));
    expect(await screen.findByTestId('cover-need')).toHaveTextContent('Rent has £20.00 for £500.00 of bills still to pay, £480.00 short.');
    unmount();
    renderApp('/cover/car');
    expect(await screen.findByTestId('cover-need')).toHaveTextContent(
      'Car is £5.00 overspent, and £10.00 short with its bills still to pay.',
    );
  });

  it('works out which bill taking money would put at risk', () => {
    const bills = due('house', bill('Water', '2026-12-20', 1000), bill('Rent', '2026-12-28', 2000));
    expect(billRisk(5000, 1000, undefined)).toBeNull();
    expect(billRisk(5000, 2000, bills)).toEqual({ needed: 3000, spare: 2000, short: 0, atRisk: undefined });
    // £25 left pays the water but not all the rent.
    expect(billRisk(5000, 2500, bills)).toMatchObject({ short: 500, atRisk: { name: 'Rent' } });
    // Asking for more than it has takes all of it, and the first bill goes short.
    expect(billRisk(5000, 9000, bills)).toMatchObject({ short: 3000, atRisk: { name: 'Water' } });
  });

  it('shows, for each category, whether taking from it would leave its own bills short', async () => {
    setup(
      1000,
      [line('food', 'Food', -1500), line('house', 'House', 4000), line('fun', 'Fun', 6000), line('car', 'Car', 9000)],
      [],
      [due('house', bill('Rent', '2026-12-28', 3000)), due('car', bill('Insurance', '2026-12-22', 2000))],
    );
    const { user } = renderApp('/cover/food');
    const house = await screen.findByRole('button', { name: 'Take it from House' });
    expect(house).toHaveAccessibleDescription('Puts Rent at risk, due 28 Dec 2026: its bills would be £5.00 short');
    expect(house).toHaveClass('picker-option-risk');
    const car = screen.getByRole('button', { name: 'Take it from Car' });
    expect(car).toHaveAccessibleDescription('Its £20.00 of bills stay covered. £70.00 is spare.');
    expect(car).not.toHaveClass('picker-option-risk');
    expect(screen.getByRole('button', { name: 'Take it from Fun' })).not.toHaveAccessibleDescription();
    expect(screen.getByRole('button', { name: 'Take it from Ready to Assign' })).not.toHaveAccessibleDescription();
    // A smaller amount leaves enough for the rent.
    const amount = screen.getByLabelText('Amount to move');
    await user.clear(amount);
    await user.type(amount, '10');
    expect(house).toHaveAccessibleDescription('Its £30.00 of bills stay covered. £10.00 is spare.');
  });

  it('says when there’s nothing to cover, nothing to take it from, or no such category', async () => {
    setup(0, [line('food', 'Food', 0), line('debt', 'Debt', -100)]);
    const { user, unmount } = renderApp('/cover/food');
    expect(await screen.findByText('Food has what it needs.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Home' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    unmount();
    const other = renderApp('/cover/debt');
    expect(await screen.findByText('No category has money left to move this month.')).toBeInTheDocument();
    other.unmount();
    renderApp('/cover/nope');
    expect(await screen.findByText('That category no longer exists.')).toBeInTheDocument();
  });

  it('shows why the budget couldn’t load', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/budget/2026-12': { status: 500, body: { error: 'Budget broke' } },
      'GET /api/dashboard': dashboard(),
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    renderApp('/cover/food');
    expect(await within(await screen.findByRole('dialog', { name: 'Cover' })).findByText('Budget broke')).toBeInTheDocument();
  });
});
