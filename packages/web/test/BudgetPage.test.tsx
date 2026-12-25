import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { addMonths, currentMonth, formatMonth } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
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
          targetSnoozed: false,
          targetFunded: 0,
          targetRule: null,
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
          targetSnoozed: false,
          targetFunded: 0,
          targetRule: null,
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
          targetSnoozed: false,
          targetFunded: 0,
          targetRule: null,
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
    expect(screen.getByRole('link', { name: 'Categorise them' })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = none and month = 2026-12')}`,
    );
  });

  it('says what overspending will come out of next month, until the month is over', async () => {
    const now = currentMonth();
    const last = addMonths(now, -1);
    mockApi({
      [`GET /api/budget/${now}`]: budget({ month: now }),
      [`GET /api/budget/${last}`]: budget({ month: last }),
      'GET /api/accounts': [],
    });
    const { user } = renderApp(`/budget/${now}`);
    const warning = /overspent by £5.00 this month/;
    expect(await screen.findByText(warning)).toHaveTextContent(`comes out of Ready to Assign in ${formatMonth(addMonths(now, 1))}`);
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('heading', { name: formatMonth(last) })).toBeInTheDocument();
    await screen.findByTestId('category-Power');
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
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
    await waitFor(() => {
      expect(api.sent('PUT', '/api/budget/2026-12/categories/rent')).toHaveLength(1);
    });
    expect(api.sent('PUT', '/api/budget/2026-12/categories/rent')[0]?.body).toEqual({ amount: 125050 });
    await waitFor(() => {
      expect(rent).toHaveValue('1250.00');
    });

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
    await waitFor(() => {
      expect(api.sent('PUT', '/api/budget/2026-12/categories/power')).toHaveLength(1);
    });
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
    // The popover's own class mustn't replace the button's, or the row jumps as it opens.
    expect(summary).toHaveClass('plain-button', 'ant-popover-open');
    const rows = await screen.findAllByTestId('scheduled-payment');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Wed 2 Dec' + 'Cleaner' + '-£30.00' + 'Paid',
      'Wed 9 Dec' + 'Cleaner' + '-£30.00' + 'Not seen',
      'Sun 20 Dec' + 'Window cleaner' + 'Any amount' + 'Due',
    ]);
    expect(screen.getByText(/may be late, or paid in a way/)).toBeInTheDocument();
  });

  it('lists the transactions a category’s activity is made of, from its amount', async () => {
    const path = `GET /api/budget/${month}/categories/power/activity`;
    const item = { id: 'a', date: '2026-12-04', payee: 'Power Co', amount: -700, account: 'Current', split: false };
    const api = setup(budget(), {
      [path]: [item, { ...item, id: 'b', date: '2026-12-02', payee: 'Big shop', amount: 200, split: true }],
      [`GET /api/budget/${month}/categories/phone/activity`]: [],
      [`GET /api/budget/${month}/categories/rent/activity`]: { status: 500, body: { error: 'Nope' } },
    });
    const { user } = renderApp(`/budget/${month}`);
    const open = async (name: string) =>
      user.click(await screen.findByRole('button', { name: new RegExp(`^What makes up activity in ${name}`) }));
    await screen.findByTestId('category-Power');
    // Nothing is fetched until it's asked for.
    expect(api.sent('GET', path.slice(4))).toHaveLength(0);

    await open('Power');
    const rows = await screen.findAllByTestId('activity-item');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Fri 4 Dec' + 'Power Co ' + 'Current' + '-£7.00',
      'Wed 2 Dec' + 'Big shop Split' + 'Current' + '£2.00',
    ]);
    expect(screen.getByText('Activity in Power, December 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Transactions' })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = Power and month = 2026-12')}`,
    );

    await open('Phone');
    expect(await screen.findByText('No transactions this month.')).toBeInTheDocument();
    await open('Rent');
    expect(await screen.findByText('Nope')).toBeInTheDocument();
  });

  it('shows targets', async () => {
    const [bills] = budget().groups;
    const monthly = { kind: 'monthly', mode: 'add', amount: 5000, dueDate: null, repeat: true, every: 1, unit: 'month' };
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((c) =>
              c.id === 'rent'
                ? { ...c, target: 5000, targetFunded: 100000, targetRule: monthly }
                : c.id === 'power'
                  ? { ...c, target: 90000, targetRule: { ...monthly, kind: 'weekly', amount: 22500, dueDate: '2026-12-05', unit: 'week' } }
                  : c,
            ),
          },
        ],
      }),
    );
    renderApp(`/budget/${month}`);
    const rent = await screen.findByTestId('category-Rent');
    // Rent's target is met by what was assigned, even though most of it has been spent.
    expect(within(rent).getByText('Target £50.00 by the last day of each month')).toBeInTheDocument();
    expect(within(screen.getByTestId('category-Power')).getByText('Target £225.00 every Saturday · £900.00 to go')).toBeInTheDocument();
    expect(within(screen.getByTestId('category-Phone')).getByText('Set target')).toBeInTheDocument();
  });

  it('shows how far through funding each target is, marking the steps of a longer one', async () => {
    const rule = (fields: Record<string, unknown>) => ({ mode: 'add', dueDate: '2027-05-01', repeat: true, every: 1, ...fields });
    const [bills] = budget().groups;
    const lines: Record<string, Record<string, unknown>> = {
      // A yearly target of £600 over six months, £300 found: ahead of the £100 due by the end of December.
      rent: {
        targetRule: rule({ kind: 'yearly', unit: 'year', amount: 60000 }),
        targetProgress: { saved: 30000, total: 60000, steps: 6, step: 1, due: 10000 },
      },
      // A one-off of £1,200 over three months with £100 found: behind the £400 due by now.
      power: {
        targetRule: rule({ kind: 'custom', unit: 'month', repeat: false, amount: 120000 }),
        targetProgress: { saved: 10000, total: 120000, steps: 3, step: 1, due: 40000 },
      },
      // Weekly, four times this month, with all of it found; and a target asking for nothing.
      phone: {
        targetRule: rule({ kind: 'weekly', unit: 'week', amount: 5000 }),
        targetProgress: { saved: 25000, total: 20000, steps: 4, step: 4, due: 20000 },
      },
      water: {
        hidden: false,
        targetRule: rule({ kind: 'monthly', unit: 'month', amount: 0 }),
        targetProgress: { saved: 0, total: 0, steps: 1, step: 1, due: 0 },
      },
    };
    setup(budget({ groups: [{ ...bills, categories: bills!.categories.map((c) => ({ ...c, ...lines[c.id] })) }] }));
    renderApp(`/budget/${month}`);
    const rent = await screen.findByRole('progressbar', { name: 'Target progress for Rent' });
    expect(rent).toHaveAttribute('aria-valuetext', '£300.00 of £600.00 found. £100.00 by the end of this month.');
    expect(within(rent).getAllByTestId('target-step')).toHaveLength(5);
    expect(within(rent).getAllByTestId('target-step')[0]).toHaveClass('now');
    expect(rent.firstElementChild).toHaveStyle({ width: '50%' });
    expect(rent.firstElementChild).not.toHaveClass('behind');

    const power = screen.getByRole('progressbar', { name: 'Target progress for Power' });
    expect(power.firstElementChild).toHaveClass('behind');

    const phone = screen.getByRole('progressbar', { name: 'Target progress for Phone' });
    expect(phone).toHaveAttribute('aria-valuetext', '£250.00 of £200.00 this month.');
    expect(phone).toHaveAttribute('aria-valuenow', '20000');
    expect(phone.firstElementChild).toHaveClass('done');
    expect(screen.queryByRole('progressbar', { name: 'Target progress for Water' })).not.toBeInTheDocument();
  });

  it('sets weekly, monthly, yearly and custom targets from this month on, or ends them', async () => {
    let current = budget();
    const line = (id: string, changes: Record<string, unknown>) => {
      const [bills] = current.groups;
      current = budget({ groups: [{ ...bills, categories: bills!.categories.map((c) => (c.id === id ? { ...c, ...changes } : c)) }] });
    };
    line('rent', {
      target: 5000,
      targetSetHere: false,
      targetSnoozed: false,
      targetRule: { kind: 'monthly', mode: 'refill', amount: 5000, dueDate: '2000-01-12', repeat: true, every: 1, unit: 'month' },
    });
    const api = setup(() => current, {
      'PUT /api/budget/2026-12/categories/phone/target': ({ body }: { body: { amount: number | null } }) => {
        line('phone', { target: body.amount, targetRule: body.amount === null ? null : body, targetSetHere: true });
        return { month, categoryId: 'phone', ...body };
      },
      'PUT /api/budget/2026-12/categories/rent/target': { status: 400, body: { error: 'Nope' } },
    });
    const sent = () => api.sent('PUT', '/api/budget/2026-12/categories/phone/target').map((request) => request.body);
    const { user } = renderApp(`/budget/${month}`);
    const phone = () => screen.getByTestId('category-Phone');
    const dialog = () => screen.getByRole('dialog');
    const choose = async (label: string, option: string | RegExp) => {
      await user.click(within(dialog()).getByLabelText(label, { selector: 'input' }));
      await user.click(await screen.findByRole('option', { name: option }));
    };
    const save = () => user.click(within(dialog()).getByRole('button', { name: 'Save target' }));
    const base = { mode: 'add', repeat: true, every: 1 };

    // Monthly, by the last day of the month, setting aside another amount.
    await user.click(await screen.findByRole('button', { name: 'Target for Phone' }));
    expect(within(dialog()).getByText('Applies from December 2026 until a later month sets another.')).toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await save();
    expect(within(dialog()).getByText('Enter an amount, such as 46 or 12.50')).toBeInTheDocument();
    await user.type(within(dialog()).getByLabelText('I need'), 'lots');
    await save();
    expect(within(dialog()).getByText('Enter an amount, such as 46 or 12.50')).toBeInTheDocument();
    await user.clear(within(dialog()).getByLabelText('I need'));
    await user.type(within(dialog()).getByLabelText('I need'), '30');
    expect(within(dialog()).getByText('Set aside another £30.00')).toBeInTheDocument();
    await save();
    await waitFor(() => {
      expect(sent()).toEqual([{ ...base, kind: 'monthly', amount: 3000, dueDate: '2000-01-31', unit: 'month' }]);
    });
    expect(await within(phone()).findByText('Target £30.00 by the last day of each month · £30.00 to go')).toBeInTheDocument();

    // Monthly by the 2nd; then weekly on Mondays, refilling.
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    expect(within(dialog()).getByLabelText('I need')).toHaveValue('30.00');
    await choose('By', 'The 2nd');
    await save();
    await waitFor(() => {
      expect(sent()[1]).toMatchObject({ kind: 'monthly', dueDate: '2000-01-02' });
    });
    expect(await within(phone()).findByText(/Target £30.00 by the 2nd of each month/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    await user.click(within(dialog()).getByText('Weekly'));
    await choose('Every', 'Monday');
    await choose('Next month I want to', /^Refill up to £30.00\/week/);
    await save();
    await waitFor(() => {
      expect(sent()[2]).toEqual({ ...base, mode: 'refill', kind: 'weekly', amount: 3000, dueDate: '2026-12-07', unit: 'week' });
    });
    expect(await within(phone()).findByText(/Target £30.00 every Monday/)).toBeInTheDocument();

    // Yearly needs a date.
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    expect(within(dialog()).getByText('Monday')).toBeInTheDocument();
    await user.click(within(dialog()).getByText('Yearly'));
    await save();
    expect(within(dialog()).getByText('Choose when it’s due')).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText('By'), { target: { value: '2027-03-01' } });
    expect(within(dialog()).getByText('Next year I want to')).toBeInTheDocument();
    await save();
    await waitFor(() => {
      expect(sent()[3]).toMatchObject({ kind: 'yearly', dueDate: '2027-03-01', unit: 'year' });
    });
    expect(await within(phone()).findByText(/Target £30.00 by 1 Mar each year/)).toBeInTheDocument();

    // Custom: every two weeks, then once.
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    expect(within(dialog()).getByLabelText('By')).toHaveValue('2027-03-01');
    await user.click(within(dialog()).getByText('Custom'));
    expect(within(dialog()).getByLabelText('Due on')).toHaveValue('2027-03-01');
    await choose('I want to', /^Set aside £30.00/);
    fireEvent.change(within(dialog()).getByLabelText('Every'), { target: { value: '2' } });
    await choose('Unit', 'Week');
    await save();
    await waitFor(() => {
      expect(sent()[4]).toEqual({ ...base, kind: 'custom', amount: 3000, dueDate: '2027-03-01', every: 2, unit: 'week' });
    });
    expect(await within(phone()).findByText(/Target £30.00 every 2 weeks from 1 Mar 2027/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    await user.click(within(dialog()).getByLabelText('Repeat'));
    await save();
    await waitFor(() => {
      expect(sent()[5]).toMatchObject({ kind: 'custom', repeat: false });
    });
    expect(await within(phone()).findByText(/Target £30.00 by 1 Mar 2027/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    await user.click(within(dialog()).getByLabelText('Repeat'));
    fireEvent.change(within(dialog()).getByLabelText('Every'), { target: { value: '1' } });
    await choose('Unit', 'Month');
    await save();
    expect(await within(phone()).findByText(/Target £30.00 every month from 1 Mar 2027/)).toBeInTheDocument();

    // Cancel or closing changes nothing; Delete ends the target.
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Target for Phone' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(sent().at(-1)).toEqual({ amount: null });
    });
    expect(sent()).toHaveLength(8);
    expect(await within(phone()).findByText('Set target')).toBeInTheDocument();

    // A target from an earlier month can be ended from this one.
    expect(within(screen.getByTestId('category-Rent')).getByText(/Target £50.00 by the 12th of each month/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Target for Rent' }));
    expect(within(dialog()).getByText(/Carried on from an earlier month/)).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
  }, 30_000);

  it('goes back to the earlier month’s target, only where this month changed it', async () => {
    const [bills] = budget().groups;
    const monthly = { kind: 'monthly', mode: 'add', amount: 5000, dueDate: null, repeat: true, every: 1, unit: 'month' };
    const lines: Record<string, Record<string, unknown>> = {
      // Changed this month; ended this month; carried on from an earlier one.
      rent: { target: 7000, targetRule: { ...monthly, amount: 7000 }, targetSetHere: true, targetBefore: monthly },
      power: { targetSetHere: true, targetBefore: { ...monthly, amount: 2000 } },
      phone: { target: 3000, targetRule: { ...monthly, amount: 3000 }, targetBefore: null },
    };
    const url = (id: string) => `/api/budget/${month}/categories/${id}/target`;
    const api = setup(() => budget({ groups: [{ ...bills, categories: bills!.categories.map((c) => ({ ...c, ...lines[c.id] })) }] }), {
      [`DELETE ${url('rent')}`]: () => {
        lines.rent = { target: 5000, targetRule: monthly, targetBefore: null };
        return { ok: true };
      },
      [`DELETE ${url('power')}`]: { status: 400, body: { error: 'Nope' } },
      [`PUT ${url('phone')}`]: () => new Promise(() => {}),
    });
    const { user } = renderApp(`/budget/${month}`);
    const open = async (name: string) => {
      await user.click(await screen.findByRole('button', { name: `Target for ${name}` }));
      return within(screen.getByRole('dialog'));
    };
    const closed = () =>
      waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    const reset = { name: 'Reset to earlier target' };

    const rent = await open('Rent');
    expect(
      rent.getByText('Goes back to £50.00 by the last day of each month, as it was before you changed it in December 2026.'),
    ).toBeInTheDocument();
    await user.click(rent.getByRole('button', reset));
    await waitFor(() => {
      expect(api.sent('DELETE', url('rent'))).toHaveLength(1);
    });
    expect(await within(screen.getByTestId('category-Rent')).findByText(/^Target £50\.00/)).toBeInTheDocument();
    await closed();
    expect((await open('Rent')).queryByRole('button', reset)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await closed();

    // An ended target can be brought back; if that fails, it's as it was.
    await user.click((await open('Power')).getByRole('button', reset));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
    expect(await within(screen.getByTestId('category-Power')).findByText('Set target')).toBeInTheDocument();
    await closed();

    // Changing a carried-on target gives it one to go back to straight away, before the server answers.
    const phone = await open('Phone');
    expect(phone.queryByRole('button', reset)).not.toBeInTheDocument();
    await user.clear(phone.getByLabelText('I need'));
    await user.type(phone.getByLabelText('I need'), '40');
    await user.click(phone.getByRole('button', { name: 'Save target' }));
    await closed();
    expect((await open('Phone')).getByText(/^Goes back to £30\.00/)).toBeInTheDocument();
  }, 30_000);

  it('opens a yearly target with the next date it’s due, once the month is past its last', async () => {
    const [bills] = budget().groups;
    const yearly = { kind: 'yearly', mode: 'add', amount: 60000, repeat: true, every: 1, unit: 'year' };
    const due: Record<string, string> = { rent: '2026-11-01', power: '2026-12-01', phone: '2027-04-01' };
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((c) => ({
              ...c,
              ...(due[c.id] && { target: 5000, targetRule: { ...yearly, dueDate: due[c.id] } }),
            })),
          },
        ],
      }),
    );
    const { user } = renderApp(`/budget/${month}`);
    for (const [name, date] of [
      ['Rent', '2027-11-01'],
      ['Power', '2026-12-01'],
      ['Phone', '2027-04-01'],
    ] as const) {
      await user.click(await screen.findByRole('button', { name: `Target for ${name}` }));
      expect(within(screen.getByRole('dialog')).getByLabelText('By')).toHaveValue(date);
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    }
  });

  it('snoozes a target for the month, says what that does, and wakes it again', async () => {
    const [bills] = budget().groups;
    const monthly = { kind: 'monthly', mode: 'add', amount: 5000, dueDate: null, repeat: true, every: 1, unit: 'month' };
    const yearly = { ...monthly, kind: 'yearly', amount: 60000, unit: 'year' };
    const lines: Record<string, Record<string, unknown>> = {
      rent: { target: 200000, targetRule: monthly },
      power: { target: 10000, targetRule: { ...yearly, dueDate: '2027-05-01' } },
      phone: { target: 60000, targetRule: { ...yearly, dueDate: '2026-12-20' }, targetSnoozed: true },
    };
    const api = setup(
      () => budget({ groups: [{ ...bills, categories: bills!.categories.map((c) => ({ ...c, ...lines[c.id] })) }] }),
      Object.fromEntries(
        ['rent', 'power', 'phone'].map((id) => [
          `PUT /api/budget/${month}/categories/${id}/target/snooze`,
          ({ body }: { body: { snoozed: boolean } }) => {
            lines[id] = { ...lines[id], targetSnoozed: body.snoozed };
            return { ok: true };
          },
        ]),
      ),
    );
    const { user } = renderApp(`/budget/${month}`);
    const open = async (name: string) => {
      await user.click(await screen.findByRole('button', { name: `Target for ${name}` }));
      return within(screen.getByRole('dialog'));
    };
    const sent = (id: string) => api.sent('PUT', `/api/budget/${month}/categories/${id}/target/snooze`).map((request) => request.body);

    const rent = await open('Rent');
    expect(rent.getByText(/Scheduled payments are still funded\. It’s back as normal in January 2027\./)).toBeInTheDocument();
    await user.click(rent.getByRole('button', { name: 'Snooze in December 2026' }));
    expect(
      await within(screen.getByTestId('category-Rent')).findByText('Target £50.00 by the last day of each month · snoozed this month'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(sent('rent')).toEqual([{ snoozed: true }]);
    });
    // Its £100 isn't partly funded: it asks for nothing now.
    expect(within(screen.getByTestId('category-Rent')).getByTestId('available')).not.toHaveAttribute('title');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // A longer one makes up the difference before it's due.
    const power = await open('Power');
    expect(power.getByText(/The other months up to when it’s due make up the difference\.$/)).toBeInTheDocument();
    await user.click(power.getByRole('button', { name: 'Cancel' }));

    // Unless there are no months left to.
    const phone = await open('Phone');
    expect(phone.getByText(/^Snoozed, so it asks for no money this month\..*there are no later months/)).toBeInTheDocument();
    await user.click(phone.getByRole('button', { name: 'Stop snoozing in December 2026' }));
    await waitFor(() => {
      expect(sent('phone')).toEqual([{ snoozed: false }]);
    });
    expect(await within(screen.getByTestId('category-Phone')).findByText(/£600\.00 to add this month$/)).toBeInTheDocument();
  });

  it('shows what a longer target will likely ask of a month still to come', async () => {
    const targetRule = { kind: 'yearly', mode: 'refill', amount: 10000, dueDate: '2027-04-01', repeat: true, every: 1, unit: 'year' };
    const [bills] = budget().groups;
    const likely = { target: 1334, targetLikely: 833, targetFunded: 0, targetRule };
    setup(budget({ groups: [{ ...bills, categories: bills!.categories.map((c) => (c.id === 'power' ? { ...c, ...likely } : c)) }] }));
    renderApp(`/budget/${month}`);
    expect(
      await within(await screen.findByTestId('category-Power')).findByText('Target £100.00 by 1 Apr each year · £8.33 to add this month'),
    ).toBeInTheDocument();
  });

  it('totals up the categories ticked, one at a time or a group at once', async () => {
    const [bills] = budget().groups;
    const rule = { kind: 'monthly', mode: 'add', amount: 5000, dueDate: null, repeat: true, every: 1, unit: 'month' };
    const lines: Record<string, Record<string, unknown>> = {
      // £20 left over from last month, and £30 of its target still to find.
      rent: { available: 12000, target: 103000, targetFunded: 100000, targetRule: rule },
      power: { target: 5000, targetLikely: 4000, targetRule: rule },
      phone: { target: 5000, targetRule: rule, targetSnoozed: true },
    };
    setup(
      budget({
        groups: [
          { ...bills, categories: bills!.categories.map((c) => ({ ...c, ...lines[c.id] })) },
          { ...bills, id: 'g2', name: 'Empty', categories: [] },
        ],
      }),
    );
    const { user } = renderApp(`/budget/${month}`);
    const totals = () =>
      within(screen.getByRole('region', { name: 'Summary' }))
        .getAllByRole('definition')
        .map((each) => each.textContent);

    await user.click(await screen.findByRole('checkbox', { name: 'Select Rent' }));
    expect(within(screen.getByRole('region', { name: 'Summary' })).getByText('Rent')).toBeInTheDocument();
    expect(totals()).toEqual(['£20.00', '£1,000.00', '-£900.00', '£120.00', '£30.00']);
    const all = screen.getByRole('checkbox', { name: 'Select all of Bills' });
    expect(all).toBePartiallyChecked();

    // The rest of the group, but not its hidden category.
    await user.click(all);
    expect(all).toBeChecked();
    expect(screen.getByText('3 categories')).toBeInTheDocument();
    expect(totals()).toEqual(['£20.00', '£1,000.00', '-£905.00', '£115.00', '£70.00']);

    // Collapsing the group or searching for something else changes nothing.
    await user.click(screen.getByRole('button', { name: 'Bills' }));
    expect(screen.getByText('3 categories')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search categories'), 'power');
    await user.click(screen.getByRole('checkbox', { name: 'Select Power' }));
    expect(screen.getByText('2 categories')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByRole('region', { name: 'Summary' })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search categories'));
    expect(screen.getByRole('checkbox', { name: 'Select all of Bills' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select all of Empty' })).toBeDisabled();
  });

  it('ticks a category or group by pressing its row, but not by pressing its controls', async () => {
    setup();
    const { user } = renderApp(`/budget/${month}`);
    const rent = await screen.findByTestId('category-Rent');
    const box = within(rent).getByRole('checkbox', { name: 'Select Rent' });
    await user.click(rent);
    expect(box).toBeChecked();
    await user.click(rent);
    expect(box).not.toBeChecked();

    await user.click(screen.getByLabelText('Assigned to Rent'));
    await user.click(screen.getByRole('button', { name: 'Target for Rent' }));
    // The panel opens outside the row, but React passes on its presses.
    await user.click(await screen.findByRole('dialog', { name: 'Target for Rent' }));
    expect(box).not.toBeChecked();

    const group = screen.getByTestId('group-Bills');
    await user.click(group);
    expect(within(group).getByRole('checkbox')).toBeChecked();
    expect(box).toBeChecked();
    await user.click(group);
    expect(box).not.toBeChecked();
  });

  it('shows the totals in red when what’s ticked is overspent, and along the bottom on a narrow screen', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }));
    setup();
    const { user } = renderApp(`/budget/${month}`);
    await user.click(await screen.findByRole('checkbox', { name: 'Select Power' }));
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(summary).toHaveClass('below');
    const [, , activity, available] = within(summary).getAllByRole('definition');
    expect(activity?.querySelector('.ant-typography-danger')).toBeNull();
    expect(available?.querySelector('.ant-typography-danger')).not.toBeNull();
  });

  it('collapses and expands a group, and remembers it on this device', async () => {
    setup();
    const { unmount } = renderApp(`/budget/${month}`);
    const bills = await screen.findByRole('button', { name: 'Bills' });
    expect(bills).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(bills);
    expect(bills).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('category-Rent')).not.toBeInTheDocument();
    // Its totals still show.
    expect(within(screen.getByTestId('group-Bills')).getByText('£1,000.00')).toBeInTheDocument();
    unmount();

    renderApp(`/budget/${month}`);
    const again = await screen.findByRole('button', { name: 'Bills' });
    expect(again).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(again);
    expect(screen.getByTestId('category-Rent')).toBeInTheDocument();
  });

  it('searches categories by their name or their group’s, looking inside collapsed groups', async () => {
    const [bills] = budget().groups;
    const fun = { ...bills!, id: 'g2', name: 'Fun', categories: [{ ...bills!.categories[0]!, id: 'games', name: 'Games' }] };
    setup(budget({ groups: [bills, fun] }));
    renderApp(`/budget/${month}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Bills' }));
    const search = screen.getByLabelText('Search categories');

    fireEvent.change(search, { target: { value: ' reNT ' } });
    expect(screen.getByTestId('category-Rent')).toBeInTheDocument();
    expect(screen.queryByTestId('category-Phone')).not.toBeInTheDocument();
    expect(screen.queryByTestId('group-Fun')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bills' })).toBeDisabled();

    fireEvent.change(search, { target: { value: 'bill' } });
    expect(screen.getByTestId('category-Rent')).toBeInTheDocument();
    expect(screen.getByTestId('category-Phone')).toBeInTheDocument();

    // Hidden categories stay hidden.
    fireEvent.change(search, { target: { value: 'water' } });
    expect(screen.getByText('No categories match.')).toBeInTheDocument();

    // Cleared, the group that was collapsed is collapsed again.
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.queryByTestId('category-Rent')).not.toBeInTheDocument();
    expect(screen.getByTestId('category-Games')).toBeInTheDocument();
  });

  it('keeps the search when moving between months', async () => {
    const next = { ...budget(), month: '2027-01' };
    setup(budget(), { 'GET /api/budget/2027-01': next });
    renderApp(`/budget/${month}`);
    fireEvent.change(await screen.findByLabelText('Search categories'), { target: { value: 'rent' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Search categories')).toHaveValue('rent');
    expect(screen.queryByTestId('category-Phone')).not.toBeInTheDocument();
  });

  it('suggests adding categories when there are none', async () => {
    setup(emptyBudget(month));
    renderApp(`/budget/${month}`);
    expect(await screen.findByText(/Start by adding a category group/)).toBeInTheDocument();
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
      { id: 'run-1', assigned: 50000, left: 0, pots },
      { assigned: 0, freed: 0, left: 100, pots },
      { assigned: 0, freed: 1500, left: 1500, pots },
      { assigned: 0, freed: 0, left: 0, pots: { error: 'Monzo is down' } },
      { status: 500, body: { error: 'Server fell over' } },
    ];
    const api = setup(budget(), { 'POST /api/budget/auto': () => replies.shift() });
    const { user } = renderApp(`/budget/${month}`);
    const button = await screen.findByRole('button', { name: 'Auto budget' });
    for (const message of [
      'Auto budget assigned £500.00',
      'Every payment and target is already funded',
      'Auto budget put £15.00 back in Ready to Assign',
      'There’s no money to assign',
      'Couldn’t sync pots: Monzo is down',
      'Server fell over',
    ]) {
      if (!message.startsWith('Couldn’t')) await user.click(button);
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
    expect(api.sent('POST', '/api/budget/auto')).toHaveLength(5);
    // You saw that run happen, so it isn't news later.
    expect(localStorage.getItem('budget.lastAutoBudgetRun')).toBe('run-1');
    // The budget is reloaded after each run.
    await waitFor(() => {
      expect(api.sent('GET', `/api/budget/${month}`).length).toBeGreaterThan(1);
    });
  }, 20_000);

  it('re-budgets: resets what this month has available, then runs auto budget', async () => {
    const order: string[] = [];
    const pots = { live: true, plan: null, made: [] };
    const api = setup(budget(), {
      [`POST /api/budget/${currentMonth()}/reset-available`]: () => {
        order.push('reset');
        return { ok: true };
      },
      'POST /api/budget/auto': () => {
        order.push('auto');
        return { id: 'run-2', assigned: 1200, left: 0, pots };
      },
    });
    const { user } = renderApp(`/budget/${month}`);
    const button = await screen.findByRole('button', { name: 'Re-budget' });

    // Changing your mind does nothing.
    await user.click(button);
    await user.click(await screen.findByRole('button', { name: 'Keep' }));
    expect(api.sent('POST', '/api/budget/auto')).toHaveLength(0);

    await user.click(button);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/then runs auto budget to share it out again/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Re-budget' }));
    expect(await screen.findByText('Auto budget assigned £12.00')).toBeInTheDocument();
    expect(order).toEqual(['reset', 'auto']);
    await waitFor(() => {
      expect(api.sent('GET', `/api/budget/${month}`).length).toBeGreaterThan(1);
    });
  });

  it('doesn’t run auto budget when re-budget couldn’t reset', async () => {
    const api = setup(budget(), {
      [`POST /api/budget/${currentMonth()}/reset-available`]: { status: 500, body: { error: 'Database is down' } },
    });
    const { user } = renderApp(`/budget/${month}`);
    await user.click(await screen.findByRole('button', { name: 'Re-budget' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Re-budget' }));
    expect(await screen.findByText('Database is down')).toBeInTheDocument();
    expect(api.sent('POST', '/api/budget/auto')).toHaveLength(0);
  });
});
