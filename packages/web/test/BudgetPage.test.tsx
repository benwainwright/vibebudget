import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { emptyBudget, mockApi, renderApp } from './harness.tsx';

const month = '2026-12';

const budget = (overrides: Record<string, unknown> = {}) => ({
  ...emptyBudget(month),
  readyToAssign: 150000,
  groups: [
    {
      id: 'g1',
      name: 'Bills',
      assigned: 100000,
      activity: -90000,
      available: 10000,
      categories: [
        {
          id: 'rent',
          name: 'Rent',
          hidden: false,
          target: null,
          targetSetHere: false,
          scheduled: [],
          billsShort: 0,
          assigned: 100000,
          activity: -90000,
          available: 10000,
        },
        {
          id: 'water',
          name: 'Water',
          hidden: true,
          target: null,
          targetSetHere: false,
          scheduled: [],
          billsShort: 0,
          assigned: 0,
          activity: 0,
          available: 0,
        },
        {
          id: 'power',
          name: 'Power',
          hidden: false,
          target: null,
          targetSetHere: false,
          scheduled: [],
          billsShort: 0,
          assigned: 0,
          activity: -500,
          available: -500,
        },
        {
          id: 'phone',
          name: 'Phone',
          hidden: false,
          target: null,
          targetSetHere: false,
          scheduled: [],
          billsShort: 0,
          assigned: 0,
          activity: 0,
          available: 0,
        },
      ],
    },
  ],
  ...overrides,
});

function setup(data: unknown = budget(), extra: Record<string, unknown> = {}) {
  return mockApi({ [`GET /api/budget/${month}`]: data, 'GET /api/accounts': [], ...extra });
}

describe('BudgetPage', () => {
  it('shows each category with what is assigned, spent and available', async () => {
    setup();
    renderApp(`/budget/${month}`);
    expect(await screen.findByText('£1,500.00')).toBeInTheDocument();
    expect(screen.getByText('Give these pounds a job')).toBeInTheDocument();
    const rent = screen.getByTestId('category-Rent');
    expect(within(rent).getByLabelText('Assigned to Rent')).toHaveValue('1000.00');
    expect(within(rent).getByText('-£900.00')).toBeInTheDocument();
    expect(within(screen.getByTestId('category-Power')).getByTestId('available')).toHaveTextContent('-£5.00');
    expect(screen.queryByTestId('category-Water')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
  });

  it('warns when more is assigned than available, and about overspending and uncategorised transactions', async () => {
    setup(budget({ readyToAssign: -100, overspentLastMonth: 2500, uncategorised: 1 }));
    renderApp(`/budget/${month}`);
    expect(await screen.findByText('You have assigned more than you have')).toBeInTheDocument();
    expect(screen.getByText(/overspent by £25.00 last month/)).toBeInTheDocument();
    expect(screen.getByText(/1 transaction this month needs a category/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Categorise them' })).toHaveAttribute('href', '/transactions?uncategorised=true&month=2026-12');
  });

  it('pluralises the uncategorised warning', async () => {
    setup(budget({ uncategorised: 3 }));
    renderApp(`/budget/${month}`);
    expect(await screen.findByText(/3 transactions this month need a category/)).toBeInTheDocument();
  });

  it('assigns money when you press Enter or leave the field', async () => {
    let current = budget();
    const api = setup(() => current, {
      'PUT /api/budget/2026-12/categories/rent': ({ body }: { body: { amount: number } }) => {
        // The saved amount comes back slightly different, as if another device changed it.
        const [bills] = current.groups;
        current = budget({
          groups: [{ ...bills, categories: bills!.categories.map((c) => (c.id === 'rent' ? { ...c, assigned: 125000 } : c)) }],
        });
        return { month, categoryId: 'rent', ...body };
      },
      'PUT /api/budget/2026-12/categories/power': ({ body }: { body: { amount: number } }) => ({ month, categoryId: 'power', ...body }),
    });
    const { user } = renderApp(`/budget/${month}`);
    const rent = await screen.findByLabelText('Assigned to Rent');
    await user.clear(rent);
    await user.type(rent, '1,250.5{Enter}');
    await waitFor(() => expect(api.sent('PUT', '/api/budget/2026-12/categories/rent')).toHaveLength(1));
    expect(api.sent('PUT', '/api/budget/2026-12/categories/rent')[0]?.body).toEqual({ amount: 125050 });
    await waitFor(() => expect(rent).toHaveValue('1250.00'));

    const power = screen.getByLabelText('Assigned to Power');
    await user.click(power);
    await user.keyboard('{Tab}');
    expect(api.sent('PUT', '/api/budget/2026-12/categories/power')).toHaveLength(0);
    await user.clear(power);
    await user.type(power, 'lots');
    fireEvent.blur(power);
    expect(power).toHaveValue('0.00');
    await user.clear(power);
    await user.type(power, '20');
    await user.keyboard('{Tab}');
    await waitFor(() => expect(api.sent('PUT', '/api/budget/2026-12/categories/power')).toHaveLength(1));
  });

  it('shows an error when assigning fails', async () => {
    setup(budget(), { 'PUT /api/budget/2026-12/categories/rent': { status: 400, body: { error: 'Nope' } } });
    const { user } = renderApp(`/budget/${month}`);
    const rent = await screen.findByLabelText('Assigned to Rent');
    await user.clear(rent);
    await user.type(rent, '1{Enter}');
    expect(await screen.findByText('Nope')).toBeInTheDocument();
  });

  it('shows the month’s scheduled payments, and warns when bills aren’t covered', async () => {
    const [bills] = budget().groups;
    const scheduled = [
      { recurringId: 'c', name: 'Cleaner', date: '2026-12-02', amount: -3000, status: 'paid' },
      { recurringId: 'c', name: 'Cleaner', date: '2026-12-09', amount: -3000, status: 'late' },
      { recurringId: 'w', name: 'Window cleaner', date: '2026-12-20', amount: null, status: 'due' },
    ];
    const due = [{ recurringId: 'r', name: 'Rent', date: '2026-12-28', amount: -100000, status: 'due' }];
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((c) =>
              c.id === 'power' ? { ...c, scheduled, billsShort: 3500 } : c.id === 'rent' ? { ...c, scheduled: due } : c,
            ),
          },
        ],
      }),
    );
    const { user } = renderApp(`/budget/${month}`);
    const power = await screen.findByTestId('category-Power');
    expect(within(power).getByTestId('bills-short')).toHaveTextContent('£35.00 short');
    expect(within(screen.getByTestId('category-Rent')).queryByTestId('bills-short')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('category-Rent')).getByText('1 scheduled')).toBeInTheDocument();
    expect(within(screen.getByTestId('category-Phone')).queryByText(/scheduled/)).not.toBeInTheDocument();

    const summary = within(power).getByRole('button', { name: 'Scheduled payments for Power' });
    expect(summary).toHaveTextContent('3 scheduled, 2 to come, 1 not seen');
    await user.click(summary);
    const rows = await screen.findAllByTestId('scheduled-payment');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Wed 2 Dec' + 'Cleaner' + '-£30.00' + 'Paid',
      'Wed 9 Dec' + 'Cleaner' + '-£30.00' + 'Not seen',
      'Sun 20 Dec' + 'Window cleaner' + 'Any amount' + 'Due',
    ]);
    expect(screen.getByText(/may be late, or paid in a way/)).toBeInTheDocument();
  });

  it('shows targets, and links to the categories page', async () => {
    const [bills] = budget().groups;
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((c) =>
              c.id === 'rent' ? { ...c, target: 5000 } : c.id === 'power' ? { ...c, target: 90000 } : c,
            ),
          },
        ],
      }),
    );
    renderApp(`/budget/${month}`);
    const rent = await screen.findByTestId('category-Rent');
    // Rent's target is met by what was assigned, even though most of it has been spent.
    expect(within(rent).getByText('Target £50.00')).toBeInTheDocument();
    expect(within(screen.getByTestId('category-Power')).getByText('Target £900.00 · £900.00 to go')).toBeInTheDocument();
    expect(within(screen.getByTestId('category-Phone')).getByText('Set target')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit categories' })).toHaveAttribute('href', '/categories');
  });

  it('sets a target from this month on, or ends it', async () => {
    let current = budget();
    const line = (id: string, changes: Record<string, unknown>) => {
      const [bills] = current.groups;
      current = budget({ groups: [{ ...bills, categories: bills!.categories.map((c) => (c.id === id ? { ...c, ...changes } : c)) }] });
    };
    line('rent', { target: 5000, targetSetHere: false });
    const api = setup(() => current, {
      'PUT /api/budget/2026-12/categories/phone/target': ({ body }: { body: { amount: number | null } }) => {
        line('phone', { target: body.amount, targetSetHere: true });
        return { month, categoryId: 'phone', ...body };
      },
      'PUT /api/budget/2026-12/categories/rent/target': { status: 400, body: { error: 'Nope' } },
    });
    const sent = () => api.sent('PUT', '/api/budget/2026-12/categories/phone/target').map((request) => request.body);
    const { user } = renderApp(`/budget/${month}`);

    await user.click(await screen.findByRole('button', { name: 'Target for Phone' }));
    expect(screen.getByText('Applies from December 2026 until a later month sets another.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'No target from here' })).not.toBeInTheDocument();
    // Saving no target where there is none changes nothing.
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(sent()).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    await user.type(screen.getByLabelText('Target amount for Phone'), 'lots{Enter}');
    expect(screen.getByText('Enter an amount, such as 300 or 12.50')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Target amount for Phone'), '{Control>}a{/Control}-30{Enter}');
    expect(await within(screen.getByTestId('category-Phone')).findByText('Target £30.00 · £30.00 to go')).toBeInTheDocument();
    await waitFor(() => expect(sent()).toEqual([{ amount: 3000 }]));

    // Saving the same amount again sends nothing; emptying the box ends the target.
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    expect(screen.getByLabelText('Target amount for Phone')).toHaveValue('30.00');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    await user.clear(screen.getByLabelText('Target amount for Phone'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent()).toEqual([{ amount: 3000 }, { amount: null }]));
    expect(await within(screen.getByTestId('category-Phone')).findByText('Set target')).toBeInTheDocument();

    // A target from an earlier month can be ended from this one.
    await user.click(screen.getByRole('button', { name: 'Target for Rent' }));
    expect(screen.getByText(/Carried on from an earlier month/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'No target from here' }));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
  });

  it('suggests adding categories when there are none', async () => {
    setup(emptyBudget(month));
    renderApp(`/budget/${month}`);
    expect(await screen.findByRole('link', { name: 'adding some categories' })).toHaveAttribute('href', '/categories');
  });

  it('moves between months', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget(),
      'GET /api/budget/2027-01': emptyBudget('2027-01'),
      'GET /api/budget/2026-11': emptyBudget('2026-11'),
      'GET /api/accounts': [],
    });
    const { user } = renderApp(`/budget/${month}`);
    await screen.findByText('£1,500.00');
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
  });

  it('shows loading and error states', async () => {
    setup({ status: 500, body: { error: 'Database unavailable' } });
    renderApp(`/budget/${month}`);
    expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
  });
});

describe('auto budget', () => {
  it('runs auto budget and says what it did', async () => {
    const pots = { live: true, plan: null, made: [] };
    const replies: unknown[] = [
      { assigned: 50000, left: 0, pots },
      { assigned: 0, left: 100, pots },
      { assigned: 0, left: 0, pots: { error: 'Monzo is down' } },
      { status: 500, body: { error: 'Server fell over' } },
    ];
    const api = setup(budget(), { 'POST /api/budget/auto': () => replies.shift() });
    const { user } = renderApp(`/budget/${month}`);
    const button = await screen.findByRole('button', { name: 'Auto budget' });
    for (const message of [
      'Auto budget assigned £500.00',
      'Every payment and target is already funded',
      'There’s no money to assign',
      'Couldn’t sync pots: Monzo is down',
      'Server fell over',
    ]) {
      if (!message.startsWith('Couldn’t')) await user.click(button);
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
    expect(api.sent('POST', '/api/budget/auto')).toHaveLength(4);
    // The budget is reloaded after each run.
    await waitFor(() => expect(api.sent('GET', `/api/budget/${month}`).length).toBeGreaterThan(1));
  }, 20_000);
});
