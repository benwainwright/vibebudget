import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { account, choose, mockApi, renderApp } from './harness.tsx';

const groups = [{ id: 'g1', name: 'Bills', sortOrder: 1 }];
const categories = [{ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false }];
const rent = {
  id: 's1',
  name: 'Rent',
  frequency: 'monthly',
  categoryId: 'rent',
  conditions: [{ type: 'text', field: 'payee', operator: 'fuzzy', value: 'landlord' }],
  sortOrder: 1,
  amount: -95000,
  anchorDate: '2026-11-01',
  isSalary: false,
  matched: 3,
  lastDate: '2026-11-01',
  lastAmount: -95000,
  nextDue: '2026-12-01',
};
const gym = {
  id: 's2',
  name: 'Gym',
  frequency: 'weekly',
  categoryId: null,
  conditions: [{ type: 'day_of_month', from: 1, to: 3 }],
  sortOrder: 2,
  amount: null,
  anchorDate: null,
  isSalary: false,
  matched: 1,
  lastDate: '2026-12-10',
  lastAmount: -1000,
  nextDue: '2026-12-17',
};
const netflix = { ...gym, id: 's3', name: 'Netflix', matched: 0, lastDate: null, lastAmount: null, nextDue: null };

function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account()],
    'GET /api/categories': { groups, categories },
    'GET /api/recurring': [rent, gym, netflix],
    ...extra,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('RecurringPage', () => {
  it('lists recurring transactions with when they were last seen and are next due', async () => {
    setup();
    renderApp('/scheduled');
    const row = await screen.findByTestId('recurring-Rent');
    expect(within(row).getByText('Monthly')).toBeInTheDocument();
    expect(await within(row).findByText('Rent', { selector: '.ant-tag, .ant-tag span' })).toBeInTheDocument();
    expect(within(row).getByText('Payee roughly matches “landlord”')).toBeInTheDocument();
    expect(within(row).getByText('1 Nov 2026')).toBeInTheDocument();
    expect(within(row).getAllByText('-£950.00')).toHaveLength(2);
    expect(within(row).getByRole('link', { name: '3 matches' })).toHaveAttribute('href', '/transactions?recurringId=s1');
    expect(within(row).getByText('Late')).toBeInTheDocument();
    const gymRow = screen.getByTestId('recurring-Gym');
    expect(within(gymRow).getByRole('link', { name: '1 match' })).toBeInTheDocument();
    expect(within(gymRow).queryByText('Late')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('recurring-Netflix')).getByText('Not seen yet')).toBeInTheDocument();
  });

  it('reorders and deletes recurring transactions', async () => {
    const api = setup({
      'PUT /api/recurring/order': [gym, rent, netflix],
      'DELETE /api/recurring/s3': { status: 500, body: { error: 'Delete failed' } },
    });
    const { user } = renderApp('/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Move Gym up' }));
    await waitFor(() => expect(api.sent('PUT', '/api/recurring/order')[0]?.body).toEqual({ ids: ['s2', 's1', 's3'] }));
    await user.click(screen.getByRole('button', { name: 'Move Rent down' }));
    await waitFor(() => expect(api.sent('PUT', '/api/recurring/order')).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'Delete Netflix' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Delete failed')).toBeInTheDocument();
  });

  it('adds a recurring transaction', async () => {
    const api = setup({
      'GET /api/recurring': [],
      'POST /api/recurring': { status: 201, body: rent },
      'POST /api/rules/preview': { count: 1, examples: [] },
    });
    const { user } = renderApp('/scheduled');
    expect(await screen.findByText('No scheduled transactions yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add scheduled transaction' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    await user.type(within(form).getByLabelText('Name'), 'Londis');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    expect(await screen.findByText('Enter some text to match')).toBeInTheDocument();
    await user.type(within(within(form).getByTestId('condition-0')).getByLabelText('Text'), 'londis');
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent(/^Matches 1 saved transaction, latest 0 shown$/);
    await choose(user, form, 'How often', 'Weekly');
    await choose(user, form, 'Category (optional)', 'Rent');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    await waitFor(() => expect(api.sent('POST', '/api/recurring')).toHaveLength(1));
    expect(api.sent('POST', '/api/recurring')[0]?.body).toEqual({
      name: 'Londis',
      frequency: 'weekly',
      categoryId: 'rent',
      conditions: [{ type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' }],
      amount: null,
      anchorDate: null,
      nextDate: null,
      matchFrom: null,
      endDate: null,
      isSalary: false,
    });
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Scheduled transaction' })).not.toBeInTheDocument());
  }, 30_000);

  it('finds possible schedules across every transaction', async () => {
    let found: unknown[] = [];
    setup({ 'GET /api/recurring/suggestions': () => found });
    const { user } = renderApp('/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Find possible schedules' }));
    expect(await screen.findByText('Nothing new found. Every repeating payment has a schedule.')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    found = [
      {
        key: 'in:employer:fortnightly:1500',
        name: 'Employer',
        frequency: 'fortnightly',
        amount: 150000,
        fixedAmount: true,
        conditions: [{ type: 'text', field: 'payee', operator: 'fuzzy', value: 'Employer' }],
        categoryId: 'income',
        count: 3,
        firstDate: '2026-06-01',
        lastDate: '2026-07-01',
        nextDate: '2026-07-15',
        examples: [],
      },
    ];
    await user.click(screen.getByRole('button', { name: 'Find possible schedules' }));
    const row = await screen.findByTestId('suggestion-Employer');
    await user.click(within(row).getByRole('button', { name: 'Schedule it' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    expect(within(form).getByRole('switch', { name: 'This is my salary' })).toBeChecked();
    await user.click(within(screen.getAllByRole('dialog').at(-1) as HTMLElement).getByRole('button', { name: 'Close' }));
  }, 30_000);

  it('shows when the suggestions can’t be found', async () => {
    setup({ 'GET /api/recurring/suggestions': { status: 500, body: { error: 'Scan broke' } } });
    const { user } = renderApp('/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Find possible schedules' }));
    expect(await screen.findByText('Scan broke')).toBeInTheDocument();
  });

  it('sets the next payment apart from the first, and when to match from', async () => {
    const api = setup({
      'GET /api/recurring': [],
      'POST /api/recurring': { status: 201, body: rent },
    });
    const { user } = renderApp('/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Add scheduled transaction' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    await user.type(within(form).getByLabelText('Name'), 'Rent');
    await user.type(within(within(form).getByTestId('condition-0')).getByLabelText('Text'), 'landlord');
    await user.type(within(form).getByLabelText('Date of one payment'), '2026-11-20');
    // The next one is a month on until you change it.
    expect(within(form).getByLabelText('Next payment')).toHaveValue('2026-12-20');
    await user.clear(within(form).getByLabelText('Next payment'));
    await user.type(within(form).getByLabelText('Next payment'), '2026-12-15');
    await user.type(within(form).getByLabelText('Match transactions from'), '2026-11-01');
    await user.type(within(form).getByLabelText('Last payment'), '2027-06-15');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    await waitFor(() => expect(api.sent('POST', '/api/recurring')).toHaveLength(1));
    expect(api.sent('POST', '/api/recurring')[0]?.body).toMatchObject({
      anchorDate: '2026-11-20',
      nextDate: '2026-12-15',
      matchFrom: '2026-11-01',
      endDate: '2027-06-15',
    });
    // A one-off has no next payment.
    await user.click(screen.getByRole('button', { name: 'Add scheduled transaction' }));
    const another = await screen.findByRole('form', { name: 'Scheduled transaction' });
    await choose(user, another, 'How often', 'One-off');
    expect(within(another).queryByLabelText('Next payment')).not.toBeInTheDocument();
    expect(within(another).queryByLabelText('Last payment')).not.toBeInTheDocument();
  }, 30_000);

  it('edits a recurring transaction and reports errors', async () => {
    let refuse = () => undefined as void;
    const api = setup({
      'PATCH /api/recurring/s1': () =>
        new Promise((resolve) => (refuse = () => resolve({ status: 404, body: { error: 'Category not found' } }))),
    });
    const { user } = renderApp('/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Edit Rent' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Rent');
    await user.clear(within(form).getByLabelText('Name'));
    await user.type(within(form).getByLabelText('Name'), 'Flat');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    // The change shows at once, then goes back when the server refuses it.
    expect(await screen.findByTestId('recurring-Flat')).toBeInTheDocument();
    await waitFor(() => expect(api.sent('PATCH', '/api/recurring/s1')).toHaveLength(1));
    refuse();
    expect(await screen.findByText('Category not found')).toBeInTheDocument();
    expect(await screen.findByTestId('recurring-Rent')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Edit Rent' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Scheduled transaction' })).not.toBeInTheDocument());
  }, 20_000);

  it('shows load errors and works before categories and accounts load', async () => {
    mockApi({ 'GET /api/recurring': { status: 500, body: { error: 'Recurring broke' } } });
    const { user } = renderApp('/scheduled');
    expect(await screen.findByText('Recurring broke')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add scheduled transaction' }));
    expect(await screen.findByRole('form', { name: 'Scheduled transaction' })).toBeInTheDocument();
  });

  it('lists before categories and accounts load', async () => {
    mockApi({ 'GET /api/recurring': [rent] });
    renderApp('/scheduled');
    expect(await screen.findByText('Unknown category')).toBeInTheDocument();
  });
});
