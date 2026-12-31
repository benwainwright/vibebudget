import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { chooseMore, mockApi, renderApp, moveItem, onPhone } from './support/harness.tsx';
import { rent, gym, netflix, waiting, setup } from './support/recurring-page.tsx';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
});

afterEach(() => vi.useRealTimers());

const heading = (name: string) => screen.getByRole('columnheader', { name: (label) => label.includes(name) });

const names = () => screen.getAllByTestId(/^recurring-/).map((row) => row.dataset['testid']?.replace('recurring-', ''));

describe('RecurringPage', () => {
  it('shows the payment you last matched or dismissed, and undoes it', async () => {
    let isUndone = false;
    const api = setup({
      'GET /api/recurring': () => [
        { ...rent, settledByHand: isUndone ? null : { date: '2026-11-01', dismissed: false } },
        { ...waiting, settledByHand: { date: '2026-12-01', dismissed: true }, nextDue: '2027-01-01' },
        { ...waiting, id: 's5', name: 'Deposit', settledByHand: { date: '2026-12-02', dismissed: true } },
      ],
      'DELETE /api/recurring/s1/payments/2026-11-01': () => {
        isUndone = true;
        return { ok: true };
      },
    });
    const { user } = renderApp('/settings/scheduled');
    const row = await screen.findByTestId('recurring-Rent');
    expect(row).toHaveTextContent('1 Nov matched by you');
    expect(screen.getByTestId('recurring-Window cleaner')).toHaveTextContent('1 Dec dismissed');
    expect(screen.queryByTestId('recurring-Deposit')).not.toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Undo for Rent' }));
    await waitFor(() => {
      expect(row).not.toHaveTextContent('matched by you');
    });
    expect(api.sent('DELETE', '/api/recurring/s1/payments/2026-11-01')).toHaveLength(1);
  });

  it('says on saving when a schedule saved earlier has no date', async () => {
    const api = setup({ 'PATCH /api/recurring/s2': {} });
    const { user } = renderApp('/settings/scheduled');
    await chooseMore({ user, name: 'Gym', item: 'Edit' });
    const form = await screen.findByRole('form', { name: 'Scheduled payment' });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(within(form).getByText('Choose a date, or the budget and forecast will leave it out')).toBeInTheDocument();
    await user.type(within(form).getByLabelText('Date of one payment'), '2026-12-10');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/recurring/s2')[0]?.body).toMatchObject({ anchorDate: '2026-12-10' });
    });
  });

  it('lists recurring transactions with when they were last seen and are next due', async () => {
    setup();
    const { user } = renderApp('/settings/scheduled');
    const row = await screen.findByTestId('recurring-Rent');
    expect(within(row).getByText('Monthly')).toBeInTheDocument();
    expect(await within(row).findByText('Rent', { selector: '.ant-tag, .ant-tag span' })).toBeInTheDocument();
    expect(within(row).getByText('landlord')).toHaveAttribute('data-role', 'value');
    expect(within(row).getByText('1 Nov')).toBeInTheDocument();
    expect(within(row).getAllByText('-£950.00')).toHaveLength(2);
    expect(within(row).getByRole('link', { name: '3 matches' })).toHaveAttribute('href', '/transactions?q=schedule%20%3D%20Rent');
    expect(within(row).getByText('Overdue')).toBeInTheDocument();
    const gymRow = screen.getByTestId('recurring-Gym');
    expect(within(gymRow).getByRole('link', { name: '1 match' })).toBeInTheDocument();
    expect(within(gymRow).queryByText('Overdue')).not.toBeInTheDocument();
    expect(screen.queryByTestId('recurring-Netflix')).not.toBeInTheDocument();
    expect(screen.getByTestId('recurring-Window cleaner')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Show inactive'));
    expect(within(await screen.findByTestId('recurring-Netflix')).getByText('Not seen yet')).toBeInTheDocument();
  });

  it('says when every schedule is inactive, and shows them', async () => {
    setup({ 'GET /api/recurring': [netflix] });
    const { user } = renderApp('/settings/scheduled');
    expect(await screen.findByText('None of your scheduled payments has anything more due.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add your first scheduled payment' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show inactive payments' }));
    expect(await screen.findByTestId('recurring-Netflix')).toBeInTheDocument();
    expect(screen.getByLabelText('Show inactive')).toBeChecked();
  });

  it('sorts by any column, both ways, with schedules not seen or not due last', async () => {
    setup({ 'GET /api/recurring': [rent, gym, { ...netflix, nextDue: '2027-01-05', query: '' }] });
    const { user } = renderApp('/settings/scheduled');
    await screen.findByTestId('recurring-Rent');
    expect(names()).toEqual(['Rent', 'Gym', 'Netflix']);
    await user.click(heading('Scheduled payment'));
    expect(names()).toEqual(['Gym', 'Netflix', 'Rent']);
    expect(screen.getByRole('button', { name: 'Move Netflix' })).toBeDisabled();
    await user.click(heading('Scheduled payment'));
    expect(names()).toEqual(['Rent', 'Netflix', 'Gym']);
    await user.click(heading('Last seen'));
    expect(names()).toEqual(['Rent', 'Gym', 'Netflix']);
    await user.click(heading('Last seen'));
    expect(names()).toEqual(['Gym', 'Rent', 'Netflix']);
    await user.click(heading('Next due'));
    expect(names()).toEqual(['Rent', 'Gym', 'Netflix']);
    await user.click(heading('Next due'));
    expect(names()).toEqual(['Netflix', 'Gym', 'Rent']);
    await user.click(heading('Next due'));
    expect(names()).toEqual(['Rent', 'Gym', 'Netflix']);
    expect(screen.getByRole('button', { name: 'Move Netflix' })).toBeEnabled();
  });

  it('cancels a schedule, once you confirm, by making its last payment today', async () => {
    let isCancelled = false;
    const api = setup({
      'GET /api/recurring': () => [
        rent,
        isCancelled ? { ...gym, query: `${gym.query} and date <= 2026-12-14`, nextDue: '2026-12-10' } : gym,
        netflix,
      ],
      'PATCH /api/recurring/s2': () => {
        isCancelled = true;
        return { ...gym, query: `${gym.query} and date <= 2026-12-14`, nextDue: '2026-12-10' };
      },
    });
    const { user } = renderApp('/settings/scheduled');
    await chooseMore({ user, name: 'Gym', item: 'Stop' });
    expect(await screen.findByText('Stop Gym? Its last payment becomes today, so nothing more is due.')).toBeInTheDocument();
    await user.click(within(screen.getByRole('tooltip')).getByRole('button', { name: 'Stop' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/recurring/s2')[0]?.body).toEqual({ query: 'day >= 1 and day <= 3 and date <= 2026-12-14' });
    });
    await waitFor(() => {
      expect(screen.queryByTestId('recurring-Gym')).not.toBeInTheDocument();
    });
    await user.click(screen.getByLabelText('Show inactive'));
    expect(
      within(await screen.findByTestId('recurring-Netflix')).queryByRole('button', { name: 'Cancel Netflix' }),
    ).not.toBeInTheDocument();
  });

  it('reorders and deletes recurring transactions', async () => {
    const api = setup({
      'PUT /api/recurring/order': [gym, rent, netflix, waiting],
      'DELETE /api/recurring/s3': { status: 500, body: { error: 'Delete failed' } },
    });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByLabelText('Show inactive'));
    await moveItem({ user, name: 'Gym', direction: 'up' });
    await waitFor(() => {
      expect(api.sent('PUT', '/api/recurring/order')[0]?.body).toEqual({ ids: ['s2', 's1', 's3', 's4'] });
    });
    await moveItem({ user, name: 'Rent', direction: 'down' });
    await waitFor(() => {
      expect(api.sent('PUT', '/api/recurring/order')).toHaveLength(2);
    });
    await chooseMore({ user, name: 'Netflix', item: 'Delete' });
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Delete failed')).toBeInTheDocument();
  });

  it('finds possible schedules across every transaction', async () => {
    let found: unknown[] = [];
    setup({ 'GET /api/recurring/suggestions': () => found });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Find possible scheduled payments' }));
    expect(await screen.findByText('Nothing new found. Every repeating payment is already scheduled.')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    found = [
      {
        key: 'in:employer:fortnightly:1500',
        name: 'Employer',
        frequency: 'fortnightly',
        amount: 150_000,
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
    await user.click(screen.getByRole('button', { name: 'Find possible scheduled payments' }));
    const row = await screen.findByTestId('suggestion-Employer');
    await user.click(within(row).getByRole('button', { name: 'Add Employer' }));
    const form = await screen.findByRole('form', { name: 'Scheduled payment' });
    expect(within(form).getByRole('switch', { name: 'This is my salary' })).toBeChecked();
    await user.click(within(screen.getAllByRole('dialog').at(-1) as HTMLElement).getByRole('button', { name: 'Close' }));
  }, 30_000);

  it('shows when the suggestions can’t be found', async () => {
    setup({ 'GET /api/recurring/suggestions': { status: 500, body: { error: 'Scan broke' } } });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Find possible scheduled payments' }));
    expect(await screen.findByText('Couldn’t load possible scheduled payments')).toBeInTheDocument();
  });

  it('shows load errors and works before categories and accounts load', async () => {
    mockApi({ 'GET /api/recurring': { status: 500, body: { error: 'Recurring broke' } } });
    const { user } = renderApp('/settings/scheduled');
    expect(await screen.findByText('Couldn’t load your scheduled payments')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add scheduled payment' }));
    expect(await screen.findByRole('form', { name: 'Scheduled payment' })).toBeInTheDocument();
  });

  it('lists before categories and accounts load', async () => {
    mockApi({ 'GET /api/recurring': [rent] });
    renderApp('/settings/scheduled');
    expect(await screen.findByText('Unknown category')).toBeInTheDocument();
  });

  it('folds the dates and buttons under each schedule on a phone', async () => {
    onPhone();
    setup({ 'GET /api/recurring': [rent, { ...rent, id: 's9', name: 'Dearer', amount: -90_000 }, { ...netflix, query: '' }] });
    renderApp('/settings/scheduled');
    const row = await screen.findByTestId('recurring-Rent');
    expect(screen.queryByRole('columnheader', { name: /Next due/ })).not.toBeInTheDocument();
    expect(row).toHaveTextContent(/Next\d+ [A-Z]/);
    expect(row).toHaveTextContent('3 matches');
    expect(screen.getByTestId('recurring-Netflix')).toHaveTextContent('Not seen yet');
    expect(screen.getByTestId('recurring-Netflix')).not.toHaveTextContent('Next');
    expect(within(row).getByRole('button', { name: 'More for Rent' })).toBeInTheDocument();
    expect(row).toHaveTextContent('Last 1 Nov');
    expect(row).not.toHaveTextContent('2026 for');
    expect(screen.getByTestId('recurring-Dearer')).toHaveTextContent('Last 1 Nov for -£950.00');
    vi.unstubAllGlobals();
  });
});
