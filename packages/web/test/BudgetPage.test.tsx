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
        { id: 'rent', name: 'Rent', hidden: false, assigned: 100000, activity: -90000, available: 10000 },
        { id: 'water', name: 'Water', hidden: true, assigned: 0, activity: 0, available: 0 },
        { id: 'power', name: 'Power', hidden: false, assigned: 0, activity: -500, available: -500 },
        { id: 'phone', name: 'Phone', hidden: false, assigned: 0, activity: 0, available: 0 },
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
    expect(screen.getByRole('link', { name: 'Categorise them' })).toHaveAttribute('href', '/transactions?uncategorised=true');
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
          groups: [
            { ...bills, categories: bills!.categories.map((c) => (c.id === 'rent' ? { ...c, assigned: 125000 } : c)) },
          ],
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

  it('adds category groups and categories', async () => {
    const api = setup(emptyBudget(month), {
      'POST /api/groups': { status: 201, body: { id: 'g2', name: 'Fun', sortOrder: 1 } },
    });
    const { user } = renderApp(`/budget/${month}`);
    expect(await screen.findByText(/Start by adding a category group/)).toBeInTheDocument();
    expect(screen.getByText('All money assigned')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Category group' }));
    await user.type(await screen.findByLabelText(/Name/), 'Fun');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(api.sent('POST', '/api/groups')[0]?.body).toEqual({ name: 'Fun' }));
  });

  it('adds a category to a group, and reports failures', async () => {
    const api = setup(budget(), { 'POST /api/categories': { status: 400, body: { error: 'Duplicate' } } });
    const { user } = renderApp(`/budget/${month}`);
    const group = await screen.findByTestId('group-Bills');
    await user.click(within(group).getByRole('button', { name: 'Category' }));
    await user.type(await screen.findByLabelText(/Name/), 'Internet');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Duplicate')).toBeInTheDocument();
    expect(api.sent('POST', '/api/categories')[0]?.body).toEqual({ groupId: 'g1', name: 'Internet' });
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
