import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { account, choose, mockApi, renderApp, moveItem, onPhone } from './harness.tsx';

const groups = [{ id: 'g1', name: 'Bills', sortOrder: 1 }];
const categories = [{ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false }];
const rent = {
  id: 's1',
  name: 'Rent',
  frequency: 'monthly',
  categoryId: 'rent',
  query: 'payee ~~ landlord',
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
  query: 'day >= 1 and day <= 3',
  sortOrder: 2,
  amount: null,
  anchorDate: null,
  isSalary: false,
  matched: 1,
  lastDate: '2026-12-10',
  lastAmount: -1000,
  nextDue: '2026-12-17',
};
// Ended before it was ever seen.
const netflix = {
  ...gym,
  id: 's3',
  name: 'Netflix',
  matched: 0,
  lastDate: null,
  lastAmount: null,
  nextDue: null,
  query: 'date <= 2026-11-30',
};
// No date, and not seen yet, so still waiting for its first payment.
const waiting = { ...gym, id: 's4', name: 'Window cleaner', matched: 0, lastDate: null, lastAmount: null, nextDue: null };

function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account()],
    'GET /api/categories': { groups, categories },
    'GET /api/recurring': [rent, gym, netflix, waiting],
    ...extra,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('RecurringPage', () => {
  it('shows the payment you last matched or dismissed, and undoes it', async () => {
    let undone = false;
    const api = setup({
      'GET /api/recurring': () => [
        { ...rent, settledByHand: undone ? null : { date: '2026-11-01', dismissed: false } },
        { ...waiting, settledByHand: { date: '2026-12-01', dismissed: true }, nextDue: '2027-01-01' },
        // A one-off that was dismissed has nothing more to come.
        { ...waiting, id: 's5', name: 'Deposit', settledByHand: { date: '2026-12-02', dismissed: true } },
      ],
      'DELETE /api/recurring/s1/payments/2026-11-01': () => {
        undone = true;
        return { ok: true };
      },
    });
    const { user } = renderApp('/settings/scheduled');
    const row = await screen.findByTestId('recurring-Rent');
    expect(row).toHaveTextContent('1 Nov 2026 matched by you');
    expect(screen.getByTestId('recurring-Window cleaner')).toHaveTextContent('1 Dec 2026 dismissed');
    expect(screen.queryByTestId('recurring-Deposit')).not.toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Undo for Rent' }));
    await waitFor(() => {
      expect(row).not.toHaveTextContent('matched by you');
    });
    expect(api.sent('DELETE', '/api/recurring/s1/payments/2026-11-01')).toHaveLength(1);
  });

  it('says straight away when a schedule saved earlier has no date', async () => {
    const api = setup({ 'PATCH /api/recurring/s2': {} });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Edit Gym' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    expect(within(form).getByText('Needed for the budget and forecast to include it')).toBeInTheDocument();
    await user.type(within(form).getByLabelText('Date of one payment'), '2026-12-10');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/recurring/s2')[0]?.body).toMatchObject({ anchorDate: '2026-12-10' });
    });
  });

  it('sets a custom repeat, starting from how often it was', async () => {
    let frequency = 'monthly';
    const api = setup({
      'GET /api/recurring': () => [
        { ...rent, frequency },
        { ...waiting, frequency: 'every 1 months' },
        { ...gym, frequency: 'every 10 days' },
      ],
      'PATCH /api/recurring/s1': () => {
        frequency = 'every 4 weeks';
        return {};
      },
    });
    const { user } = renderApp('/settings/scheduled');
    const row = await screen.findByTestId('recurring-Rent');
    expect(within(screen.getByTestId('recurring-Gym')).getByText('Every 10 days')).toBeInTheDocument();
    expect(within(screen.getByTestId('recurring-Window cleaner')).getByText('Every month')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Edit Rent' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText('Every')).not.toBeInTheDocument();
    await choose(user, dialog, 'How often', 'Custom');
    const every = within(dialog).getByLabelText('Every');
    expect(every).toHaveValue('1');
    await user.clear(every);
    await user.type(every, '4');
    await choose(user, dialog, 'Unit', 'Weeks');
    expect(within(dialog).getByLabelText('Next payment')).toHaveValue('2026-11-29');
    await user.click(within(dialog).getByRole('button', { name: 'Save scheduled transaction' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/recurring/s1')).toHaveLength(1);
    });
    expect(api.sent('PATCH', '/api/recurring/s1')[0]).toMatchObject({ body: { frequency: 'every 4 weeks', nextDate: null } });
    expect(within(await screen.findByTestId('recurring-Rent')).getByText('Every 4 weeks')).toBeInTheDocument();
  });

  it('lists recurring transactions with when they were last seen and are next due', async () => {
    setup();
    const { user } = renderApp('/settings/scheduled');
    const row = await screen.findByTestId('recurring-Rent');
    expect(within(row).getByText('Monthly')).toBeInTheDocument();
    expect(await within(row).findByText('Rent', { selector: '.ant-tag, .ant-tag span' })).toBeInTheDocument();
    expect(within(row).getByText('landlord')).toHaveAttribute('data-role', 'value');
    expect(within(row).getByText('1 Nov 2026')).toBeInTheDocument();
    expect(within(row).getAllByText('-£950.00')).toHaveLength(2);
    expect(within(row).getByRole('link', { name: '3 matches' })).toHaveAttribute('href', '/transactions?q=schedule%20%3D%20Rent');
    expect(within(row).getByText('Late')).toBeInTheDocument();
    const gymRow = screen.getByTestId('recurring-Gym');
    expect(within(gymRow).getByRole('link', { name: '1 match' })).toBeInTheDocument();
    expect(within(gymRow).queryByText('Late')).not.toBeInTheDocument();
    // Nothing more is due for Netflix, so it only shows with the inactive ones.
    expect(screen.queryByTestId('recurring-Netflix')).not.toBeInTheDocument();
    expect(screen.getByTestId('recurring-Window cleaner')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Show inactive'));
    expect(within(await screen.findByTestId('recurring-Netflix')).getByText('Not seen yet')).toBeInTheDocument();
  });

  it('sorts by any column, both ways, with schedules not seen or not due last', async () => {
    setup({ 'GET /api/recurring': [rent, gym, { ...netflix, nextDue: '2027-01-05', query: '' }] });
    const { user } = renderApp('/settings/scheduled');
    await screen.findByTestId('recurring-Rent');
    const names = () => screen.getAllByTestId(/^recurring-/).map((row) => row.dataset.testid?.replace('recurring-', ''));
    const heading = (name: string) => screen.getByRole('columnheader', { name: new RegExp(name) });
    expect(names()).toEqual(['Rent', 'Gym', 'Netflix']);
    await user.click(heading('Scheduled transaction'));
    expect(names()).toEqual(['Gym', 'Netflix', 'Rent']);
    // Moving only works in the order they're tried.
    expect(screen.getByRole('button', { name: 'Move Netflix' })).toBeDisabled();
    await user.click(heading('Scheduled transaction'));
    expect(names()).toEqual(['Rent', 'Netflix', 'Gym']);
    await user.click(heading('Last seen'));
    expect(names()).toEqual(['Rent', 'Gym', 'Netflix']);
    await user.click(heading('Last seen'));
    expect(names()).toEqual(['Gym', 'Rent', 'Netflix']);
    await user.click(heading('Next due'));
    expect(names()).toEqual(['Rent', 'Gym', 'Netflix']);
    await user.click(heading('Next due'));
    expect(names()).toEqual(['Netflix', 'Gym', 'Rent']);
    // A third press goes back to the order they're tried in.
    await user.click(heading('Next due'));
    expect(names()).toEqual(['Rent', 'Gym', 'Netflix']);
    expect(screen.getByRole('button', { name: 'Move Netflix' })).toBeEnabled();
  });

  it('cancels a schedule, once you confirm, by making its last payment today', async () => {
    let cancelled = false;
    const api = setup({
      'GET /api/recurring': () => [
        rent,
        cancelled ? { ...gym, query: `${gym.query} and date <= 2026-12-14`, nextDue: '2026-12-10' } : gym,
        netflix,
      ],
      'PATCH /api/recurring/s2': () => {
        cancelled = true;
        return { ...gym, query: `${gym.query} and date <= 2026-12-14`, nextDue: '2026-12-10' };
      },
    });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Cancel Gym' }));
    expect(await screen.findByText('Its last payment becomes today, so nothing more is due.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel it' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/recurring/s2')[0]?.body).toEqual({ query: 'day >= 1 and day <= 3 and date <= 2026-12-14' });
    });
    // Now inactive, it's hidden.
    await waitFor(() => {
      expect(screen.queryByTestId('recurring-Gym')).not.toBeInTheDocument();
    });
    // One with nothing due has nothing to cancel.
    await user.click(screen.getByLabelText('Show inactive'));
    expect(
      within(await screen.findByTestId('recurring-Netflix')).queryByRole('button', { name: 'Cancel Netflix' }),
    ).not.toBeInTheDocument();
  });

  it('opens a schedule for editing from a transaction it matched', async () => {
    setup({
      'GET /api/transactions': {
        items: [
          {
            id: 't1',
            accountId: 'acc-1',
            date: '2026-12-01',
            amount: -95000,
            payee: 'Landlord',
            memo: '',
            note: '',
            tags: [],
            categoryId: 'rent',
            source: 'bank',
            recurringId: 's1',
            splits: [],
            transferAccountId: null,
          },
        ],
        nextCursor: null,
      },
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    await user.click(await within(await screen.findByTestId('transaction-Landlord')).findByTitle('Edit this schedule'));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Rent');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Scheduled transaction' })).not.toBeInTheDocument();
    });
  });

  it('reorders and deletes recurring transactions', async () => {
    const api = setup({
      'PUT /api/recurring/order': [gym, rent, netflix, waiting],
      'DELETE /api/recurring/s3': { status: 500, body: { error: 'Delete failed' } },
    });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByLabelText('Show inactive'));
    await moveItem(user, 'Gym', 'up');
    await waitFor(() => {
      expect(api.sent('PUT', '/api/recurring/order')[0]?.body).toEqual({ ids: ['s2', 's1', 's3', 's4'] });
    });
    await moveItem(user, 'Rent', 'down');
    await waitFor(() => {
      expect(api.sent('PUT', '/api/recurring/order')).toHaveLength(2);
    });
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
    const { user } = renderApp('/settings/scheduled');
    expect(await screen.findByText('No scheduled transactions yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add scheduled transaction' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    await user.type(within(form).getByLabelText('Name'), 'Londis');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    expect(await screen.findByText('Enter a query to match transactions with')).toBeInTheDocument();
    await user.type(within(form).getByRole('combobox', { name: 'Query' }), 'payee ~~ londis');
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent(/^Matches 1 saved transaction, latest 0 shown$/);
    await choose(user, form, 'How often', 'Weekly');
    await choose(user, form, 'Category (optional)', 'Rent');
    // Without a date, it can't be saved.
    const problem = 'Needed for the budget and forecast to include it';
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    expect(await within(form).findByText(problem)).toBeInTheDocument();
    expect(api.sent('POST', '/api/recurring')).toHaveLength(0);
    await user.type(within(form).getByLabelText('Date of one payment'), '2026-12-10');
    expect(within(form).queryByText(problem)).not.toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/recurring')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/recurring')[0]?.body).toEqual({
      name: 'Londis',
      frequency: 'weekly',
      categoryId: 'rent',
      query: 'payee ~~ londis',
      amount: null,
      anchorDate: '2026-12-10',
      nextDate: null,
      isSalary: false,
    });
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Scheduled transaction' })).not.toBeInTheDocument();
    });
  }, 30_000);

  it('finds possible schedules across every transaction', async () => {
    let found: unknown[] = [];
    setup({ 'GET /api/recurring/suggestions': () => found });
    const { user } = renderApp('/settings/scheduled');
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
        query: 'payee ~~ Employer',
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
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Find possible schedules' }));
    expect(await screen.findByText('Scan broke')).toBeInTheDocument();
  });

  it('sets the next payment apart from the first', async () => {
    const api = setup({
      'GET /api/recurring': [],
      'POST /api/recurring': { status: 201, body: rent },
    });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Add scheduled transaction' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    await user.type(within(form).getByLabelText('Name'), 'Rent');
    await user.type(within(form).getByRole('combobox', { name: 'Query' }), 'payee ~ landlord');
    await user.type(within(form).getByLabelText('Date of one payment'), '2026-11-20');
    // The next one is a month on until you change it.
    expect(within(form).getByLabelText('Next payment')).toHaveValue('2026-12-20');
    await user.clear(within(form).getByLabelText('Next payment'));
    await user.type(within(form).getByLabelText('Next payment'), '2026-12-15');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/recurring')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/recurring')[0]?.body).toMatchObject({
      anchorDate: '2026-11-20',
      nextDate: '2026-12-15',
    });
    // A one-off has no next payment.
    await user.click(screen.getByRole('button', { name: 'Add scheduled transaction' }));
    const another = await screen.findByRole('form', { name: 'Scheduled transaction' });
    await choose(user, another, 'How often', 'One-off');
    expect(within(another).queryByLabelText('Next payment')).not.toBeInTheDocument();
  }, 30_000);

  it('edits a recurring transaction and reports errors', async () => {
    let refuse = () => undefined as void;
    const api = setup({
      'PATCH /api/recurring/s1': () =>
        new Promise(
          (resolve) =>
            (refuse = () => {
              resolve({ status: 404, body: { error: 'Category not found' } });
            }),
        ),
    });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Edit Rent' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Rent');
    await user.clear(within(form).getByLabelText('Name'));
    await user.type(within(form).getByLabelText('Name'), 'Flat');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    // The change shows at once, then goes back when the server refuses it.
    expect(await screen.findByTestId('recurring-Flat')).toBeInTheDocument();
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/recurring/s1')).toHaveLength(1);
    });
    refuse();
    expect(await screen.findByText('Category not found')).toBeInTheDocument();
    expect(await screen.findByTestId('recurring-Rent')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Edit Rent' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Scheduled transaction' })).not.toBeInTheDocument();
    });
  }, 20_000);

  it('shows load errors and works before categories and accounts load', async () => {
    mockApi({ 'GET /api/recurring': { status: 500, body: { error: 'Recurring broke' } } });
    const { user } = renderApp('/settings/scheduled');
    expect(await screen.findByText('Recurring broke')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add scheduled transaction' }));
    expect(await screen.findByRole('form', { name: 'Scheduled transaction' })).toBeInTheDocument();
  });

  it('lists before categories and accounts load', async () => {
    mockApi({ 'GET /api/recurring': [rent] });
    renderApp('/settings/scheduled');
    expect(await screen.findByText('Unknown category')).toBeInTheDocument();
  });

  it('folds the dates and buttons under each schedule on a phone', async () => {
    onPhone();
    setup({ 'GET /api/recurring': [rent, { ...netflix, query: '' }] });
    renderApp('/settings/scheduled');
    const row = await screen.findByTestId('recurring-Rent');
    expect(screen.queryByRole('columnheader', { name: /Next due/ })).not.toBeInTheDocument();
    expect(row).toHaveTextContent('Next due');
    expect(row).toHaveTextContent('3 matches');
    expect(screen.getByTestId('recurring-Netflix')).toHaveTextContent('Not seen yet');
    expect(screen.getByTestId('recurring-Netflix')).not.toHaveTextContent('Next due');
    expect(within(row).getByRole('button', { name: 'Edit Rent' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
