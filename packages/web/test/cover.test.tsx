import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { billRisk } from '#src/budget/bill-risk.ts';
import { emptyBudget, mockApi, renderApp } from './support/harness.tsx';

const line = ({
  id,
  name,
  available,
  extra = {},
}: {
  id: string;
  name: string;
  available: number;
  extra?: Record<string, unknown>;
}) => ({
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

const budget = ({
  readyToAssign,
  lines,
  sizes,
}: {
  readyToAssign: number;
  lines: ReturnType<typeof line>[];
  sizes: Record<string, number>;
}) => {
  const left = [...lines];
  return {
    ...emptyBudget('2026-12'),
    readyToAssign,
    groups: Object.entries(sizes).map(([name, size]) => ({
      id: name,
      name,
      assigned: 0,
      activity: 0,
      available: 0,
      categories: left.splice(0, size),
    })),
  };
};

const dashboard = (billsAtRisk: unknown[] = [], billsDue: unknown[] = []) => ({
  period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
  billsAtRisk,
  billsDue,
  upcoming: [],
  toCategorise: [],
  recent: [],
  month: '2026-12',
});

const risk = ({
  categoryId,
  name,
  available,
  needed,
}: {
  categoryId: string;
  name: string;
  available: number;
  needed: number;
}) => ({
  categoryId,
  name,
  available,
  needed,
  short: needed - Math.max(available, 0),
  payments: [
    { recurringId: 'r1', name: 'Bill', date: '2026-12-20', amount: -needed, status: 'due' },
  ],
});

afterEach(() => {
  vi.useRealTimers();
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

function setup({
  readyToAssign,
  lines,
  risks = [],
  dues = [],
  sizes = { Spending: 3, Fun: 9 },
}: {
  readyToAssign: number;
  lines: ReturnType<typeof line>[];
  risks?: unknown[];
  dues?: unknown[];
  sizes?: Record<string, number>;
}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  const state = { readyToAssign, lines: lines.map((one) => ({ ...one })) };
  return mockApi({
    'GET /api/accounts': [],
    'GET /api/budget/2026-12': () =>
      budget({ readyToAssign: state.readyToAssign, lines: state.lines, sizes }),
    'GET /api/budget/2026-11': () => ({
      ...budget({ readyToAssign: state.readyToAssign, lines: state.lines, sizes }),
      month: '2026-11',
    }),
    'POST /api/budget/2026-11/move': { ok: true },
    'GET /api/dashboard': dashboard(risks, dues),
    'POST /api/budget/2026-12/move': ({
      body,
    }: {
      body: { fromCategoryId: string; toCategoryId: string; amount: number };
    }) => {
      for (const one of state.lines) {
        if (one.id === body.fromCategoryId) {
          one.available -= body.amount;
        }
        if (one.id === body.toCategoryId) {
          one.available += body.amount;
        }
      }
      if (body.fromCategoryId === 'income') {
        state.readyToAssign -= body.amount;
      }
      return { ok: true };
    },
    'GET /api/settings/dashboard': { order: ['overspent', 'bills'], hidden: [], categories: [] },
  });
}

describe('covering a category from the home page', () => {
  it('opens from an overspent category, and covers it in one tap from a category with enough', async () => {
    const api = setup({
      readyToAssign: 0,
      lines: [
        line({ id: 'food', name: 'Food', available: -1500 }),
        line({ id: 'rent', name: 'Rent', available: 20_000 }),
        line({ id: 'gone', name: 'Gone', available: 9000, extra: { hidden: true } }),
        line({ id: 'fun', name: 'Fun', available: 1000 }),
        line({ id: 'none', name: 'None', available: 0 }),
      ],
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Cover Food' }));
    expect(await screen.findByRole('heading', { name: 'Cover Food' })).toBeInTheDocument();
    expect(screen.getByTestId('cover-need')).toHaveTextContent(
      'Food has spent £15.00 more than it had.',
    );
    expect(screen.getByLabelText('Amount to move')).toHaveValue('15.00');
    const list = screen.getByRole('list', { name: 'Take it from' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((button) => button.textContent.split(',', 1)[0]),
    ).toEqual(['Take it from Rent', 'Take it from Gone', 'Take it from Fun']);
    expect(within(list).getByText('Spending')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Take it from Rent\b/ }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/move')[0]?.body).toEqual({
        fromCategoryId: 'rent',
        toCategoryId: 'food',
        amount: 1500,
      });
    });
    expect(await screen.findByText('Moved £15.00 from Rent to Food')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/move')[1]?.body).toEqual({
        fromCategoryId: 'food',
        toCategoryId: 'rent',
        amount: 1500,
      });
    });
  });

  it('takes what a category has when it has less, and stays until it’s covered', async () => {
    const api = setup({
      readyToAssign: 500,
      lines: [
        line({ id: 'food', name: 'Food', available: -1500 }),
        line({ id: 'fun', name: 'Fun', available: 1000 }),
      ],
    });
    const { user } = renderApp('/cover/food');
    await user.click(await screen.findByRole('button', { name: /^Take it from Fun\b/ }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/move')[0]?.body).toMatchObject({
        fromCategoryId: 'fun',
        amount: 1000,
      });
    });
    expect(await screen.findByTestId('cover-need')).toHaveTextContent(
      'Food has spent £5.00 more than it had.',
    );
    const amount = screen.getByLabelText('Amount to move');
    expect(amount).toHaveValue('5.00');
    await user.clear(amount);
    await user.type(amount, 'lots');
    expect(screen.getByRole('button', { name: /^Take it from Ready to Assign\b/ })).toBeDisabled();
    await user.clear(amount);
    await user.type(amount, '2');
    await user.click(screen.getByRole('button', { name: /^Take it from Ready to Assign\b/ }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/move')[1]?.body).toEqual({
        fromCategoryId: 'income',
        toCategoryId: 'food',
        amount: 200,
      });
    });
    expect(screen.getByRole('heading', { name: 'Cover Food' })).toBeInTheDocument();
  });

  it('funds a bill at risk, from the home page, for what its bills still need', async () => {
    setup({
      readyToAssign: 0,
      lines: [
        line({ id: 'rent', name: 'Rent', available: 2000 }),
        line({ id: 'car', name: 'Car', available: -500 }),
        line({ id: 'fun', name: 'Fun', available: 100_000 }),
      ],
      risks: [
        risk({ categoryId: 'rent', name: 'Rent', available: 2000, needed: 50_000 }),
        risk({ categoryId: 'car', name: 'Car', available: -500, needed: 1000 }),
      ],
    });
    const { user, unmount } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Cover Rent' }));
    expect(await screen.findByTestId('cover-need')).toHaveTextContent(
      'Rent has £20.00 for £500.00 of bills still to pay, £480.00 short.',
    );
    unmount();
    renderApp('/cover/car');
    expect(await screen.findByTestId('cover-need')).toHaveTextContent(
      'Car is £5.00 overspent, and £10.00 short with its bills still to pay.',
    );
  });

  it('works out which bill taking money would put at risk', () => {
    const bills = due(
      'house',
      bill({ name: 'Water', date: '2026-12-20', amount: 1000 }),
      bill({ name: 'Rent', date: '2026-12-28', amount: 2000 }),
    );
    expect(billRisk({ available: 5000, taking: 1000, due: undefined })).toBeNull();
    expect(billRisk({ available: 5000, taking: 2000, due: bills })).toEqual({
      needed: 3000,
      spare: 2000,
      short: 0,
      atRisk: undefined,
    });
    expect(billRisk({ available: 5000, taking: 2500, due: bills })).toMatchObject({
      short: 500,
      atRisk: { name: 'Rent' },
    });
    expect(billRisk({ available: 5000, taking: 9000, due: bills })).toMatchObject({
      short: 3000,
      atRisk: { name: 'Water' },
    });
  });

  it('shows, for each category, whether taking from it would leave its own bills short', async () => {
    setup({
      readyToAssign: 1000,
      lines: [
        line({ id: 'food', name: 'Food', available: -1500 }),
        line({ id: 'house', name: 'House', available: 4000 }),
        line({ id: 'fun', name: 'Fun', available: 6000 }),
        line({ id: 'car', name: 'Car', available: 9000 }),
      ],
      risks: [],
      dues: [
        due('house', bill({ name: 'Rent', date: '2026-12-28', amount: 3000 })),
        due('car', bill({ name: 'Insurance', date: '2026-12-22', amount: 2000 })),
      ],
    });
    const { user } = renderApp('/cover/food');
    const house = await screen.findByRole('button', { name: /^Take it from House\b/ });
    expect(house).toHaveTextContent(
      'Puts Rent at risk, due 28 Dec: its bills would be £5.00 short',
    );
    expect(house).toHaveClass('picker-option-risk');
    const car = screen.getByRole('button', { name: /^Take it from Car\b/ });
    expect(car).toHaveTextContent('Its £20.00 of bills stay covered. £70.00 is spare.');
    expect(car).not.toHaveClass('picker-option-risk');
    expect(screen.getByRole('button', { name: /^Take it from Fun\b/ })).not.toHaveTextContent(
      /risk|bills/,
    );
    expect(
      screen.getByRole('button', { name: /^Take it from Ready to Assign\b/ }),
    ).not.toHaveTextContent(/risk|bills/);
    const amount = screen.getByLabelText('Amount to move');
    await user.clear(amount);
    await user.type(amount, '10');
    expect(house).toHaveTextContent('Its £30.00 of bills stay covered. £10.00 is spare.');
  });

  it('lists the category’s own group first, and groups with a bill at risk last', async () => {
    setup({
      readyToAssign: 1000,
      lines: [
        line({ id: 'rent', name: 'Rent', available: 4000 }),
        line({ id: 'tax', name: 'Tax', available: 9000 }),
        line({ id: 'trip', name: 'Trip', available: 5000 }),
        line({ id: 'games', name: 'Games', available: 6000 }),
        line({ id: 'food', name: 'Food', available: -1500 }),
        line({ id: 'pub', name: 'Pub', available: 3000 }),
        line({ id: 'gift', name: 'Gift', available: 7000 }),
      ],
      risks: [],
      dues: [
        due('rent', bill({ name: 'Rent', date: '2026-12-28', amount: 3000 })),
        due('pub', bill({ name: 'Tab', date: '2026-12-22', amount: 3000 })),
      ],
      sizes: { Bills: 2, Saving: 1, Everyday: 3, Others: 1 },
    });
    const { user } = renderApp('/cover/food');
    const list = await screen.findByRole('list', { name: 'Take it from' });
    const order = () =>
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.querySelector('button')?.textContent.split(',', 1)[0]?.slice(13));
    expect(order()).toEqual(['Games', 'Pub', 'Ready to Assign', 'Trip', 'Gift', 'Rent', 'Tax']);
    expect(
      [...list.querySelectorAll('.picker-group')].map((heading) => heading.textContent),
    ).toEqual(['Everyday', 'Saving', 'Others', 'Bills']);
    const amount = screen.getByLabelText('Amount to move');
    await user.clear(amount);
    await user.type(amount, '5');
    expect(order()).toEqual(['Games', 'Pub', 'Ready to Assign', 'Rent', 'Tax', 'Trip', 'Gift']);
  });

  it('leaves this pay period’s bills out of another month, and goes back to the budget', async () => {
    const api = setup({
      readyToAssign: 0,
      lines: [
        line({ id: 'food', name: 'Food', available: 0 }),
        line({ id: 'debt', name: 'Debt', available: -1000 }),
        line({ id: 'house', name: 'House', available: 3000 }),
      ],
      risks: [risk({ categoryId: 'debt', name: 'Debt', available: -1000, needed: 5000 })],
      dues: [due('house', bill({ name: 'Rent', date: '2026-12-28', amount: 3000 }))],
    });
    const { user, unmount } = renderApp('/cover/debt?month=2026-11');
    expect(await screen.findByTestId('cover-need')).toHaveTextContent(
      'Debt has spent £10.00 more than it had.',
    );
    const house = screen.getByRole('button', { name: /^Take it from House\b/ });
    expect(house).not.toHaveTextContent(/risk|bills/);
    await user.click(house);
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-11/move')).toHaveLength(1);
    });
    unmount();
    renderApp('/cover/food?month=2026-11');
    expect(await screen.findByRole('button', { name: 'Back to Budget' })).toBeInTheDocument();
  });

  it('says when there’s nothing to cover, nothing to take it from, or no such category', async () => {
    setup({
      readyToAssign: 0,
      lines: [
        line({ id: 'food', name: 'Food', available: 0 }),
        line({ id: 'debt', name: 'Debt', available: -100 }),
      ],
    });
    const { user, unmount } = renderApp('/cover/food');
    expect(await screen.findByText('Food has what it needs.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Home' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    unmount();
    const other = renderApp('/cover/debt');
    expect(
      await screen.findByText('No category has money left to move this month.'),
    ).toBeInTheDocument();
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
    expect(
      await within(await screen.findByRole('dialog', { name: 'Cover' })).findByText(
        'Couldn’t load your budget',
      ),
    ).toBeInTheDocument();
  });
});
