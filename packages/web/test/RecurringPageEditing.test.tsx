import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, renderApp } from './harness.tsx';
import { rent, gym, waiting, setup } from './RecurringPageFixtures.tsx';

let refuse = () => undefined as void;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
});

afterEach(() => vi.useRealTimers());

describe('RecurringPage', () => {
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
    await choose({ user, container: dialog, label: 'How often', option: 'Custom' });
    const every = within(dialog).getByLabelText('Every');
    expect(every).toHaveValue('1');
    await user.clear(every);
    await user.type(every, '4');
    await choose({ user, container: dialog, label: 'Unit', option: 'Weeks' });
    expect(within(dialog).getByLabelText('Next payment')).toHaveValue('2026-11-29');
    await user.click(within(dialog).getByRole('button', { name: 'Save scheduled transaction' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/recurring/s1')).toHaveLength(1);
    });
    expect(api.sent('PATCH', '/api/recurring/s1')[0]).toMatchObject({ body: { frequency: 'every 4 weeks', nextDate: null } });
    expect(within(await screen.findByTestId('recurring-Rent')).getByText('Every 4 weeks')).toBeInTheDocument();
  });

  it('opens a schedule for editing from a transaction it matched', async () => {
    setup({
      'GET /api/transactions': {
        items: [
          {
            id: 't1',
            accountId: 'acc-1',
            date: '2026-12-01',
            amount: -95_000,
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
    await choose({ user, container: form, label: 'How often', option: 'Weekly' });
    await choose({ user, container: form, label: 'Category (optional)', option: 'Rent' });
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
    await user.click(screen.getByRole('button', { name: 'Add scheduled transaction' }));
    const another = await screen.findByRole('form', { name: 'Scheduled transaction' });
    await choose({ user, container: another, label: 'How often', option: 'One-off' });
    expect(within(another).queryByLabelText('Next payment')).not.toBeInTheDocument();
  }, 30_000);

  it('edits a recurring transaction and reports errors', async () => {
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
});
