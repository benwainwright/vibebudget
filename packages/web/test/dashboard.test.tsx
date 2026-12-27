import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { account, mockApi, renderApp } from './support/harness.tsx';

const dashboard = (overrides: Record<string, unknown> = {}) => ({
  period: { from: '2026-11-28', to: '2026-12-27', fromPay: true },
  billsAtRisk: [],
  upcoming: [],
  toCategorise: [],
  recent: [],
  month: '2026-12',
  ...overrides,
});

const suggestion = ({
  name,
  lastDate,
  extra = {},
}: {
  name: string;
  lastDate: string;
  extra?: Record<string, unknown>;
}) => ({
  key: `out:${name.toLowerCase()}:monthly:11`,
  name,
  frequency: 'monthly',
  amount: -1099,
  fixedAmount: true,
  query: `payee ~~ ${name}`,
  categoryId: null,
  count: 4,
  firstDate: '2026-09-03',
  lastDate,
  nextDate: '2027-01-03',
  examples: [],
  ...extra,
});

const upcoming = (payment: { [field: string]: unknown; date: string; amount: number | null }) => ({
  due: payment.date,
  splits: [],
  usual: { amount: payment.amount, categoryId: null, isSalary: false },
  ...payment,
});

describe('DashboardPage', () => {
  it('suggests schedules for recent payments that repeat, to set up or dismiss', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    let suggestions = [
      suggestion({ name: 'Netflix', lastDate: '2026-12-03' }),
      suggestion({
        name: 'Octopus',
        lastDate: '2026-12-10',
        extra: { fixedAmount: false, amount: -5500, key: 'out:octopus:monthly:varies' },
      }),
      suggestion({ name: 'Old', lastDate: '2026-11-01' }),
    ];
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/dashboard': dashboard(),
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/recurring': [],
      'GET /api/recurring/suggestions': () => suggestions,
      'POST /api/recurring/suggestions/dismiss': ({ body }: { body: { key: string } }) => {
        suggestions = suggestions.filter((item) => item.key !== body.key);
        return { ok: true };
      },
      'POST /api/recurring': { status: 201, body: {} },
    });
    const { user } = renderApp('/');
    const netflix = await screen.findByTestId('suggestion-Netflix');
    expect(netflix).toHaveTextContent(
      /4 payments since 3 Sept?, last on 3 Dec\. Next expected 3 Jan 2027\./,
    );
    expect(
      within(screen.getByTestId('suggestion-Octopus')).getByText('(varies)'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('suggestion-Old')).not.toBeInTheDocument();

    await user.click(
      within(screen.getByTestId('suggestion-Octopus')).getByRole('button', {
        name: 'Dismiss Octopus',
      }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId('suggestion-Octopus')).not.toBeInTheDocument();
    });
    expect(api.sent('POST', '/api/recurring/suggestions/dismiss')[0]?.body).toEqual({
      key: 'out:octopus:monthly:varies',
    });

    await user.click(within(netflix).getByRole('button', { name: 'Add Netflix' }));
    const form = await screen.findByRole('form', { name: 'Scheduled payment' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Netflix');
    expect(within(form).getByLabelText('Date of one payment')).toHaveValue('3 Dec 2026');
    expect(within(form).getByLabelText('Next payment')).toHaveValue('3 Jan 2027');
    await user.click(within(form).getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/recurring')[0]?.body).toMatchObject({
        name: 'Netflix',
        amount: -1099,
      });
    });
    vi.useRealTimers();
  }, 30_000);

  it('shows balances and bills at risk', async () => {
    mockApi({
      'GET /api/accounts': [
        account(),
        account({ id: 'acc-2', name: 'Savings', balance: 50_000 }),
        account({ id: 'acc-3', name: 'House', onBudget: false, balance: 20_000_000 }),
        account({ id: 'acc-4', name: 'Old', closed: true }),
        account({ id: 'acc-5', name: 'Secret', hidden: true }),
        account({
          id: 'pot-1',
          name: 'Holiday',
          balance: 7000,
          pot: { accountId: 'acc-1', potId: 'holiday' },
        }),
        account({
          id: 'pot-2',
          name: 'Stash',
          balance: 9900,
          pot: { accountId: 'acc-1', potId: 'stash' },
        }),
      ],
      'GET /api/pots/all': { accounts: [], hiddenPotIds: ['stash'] },
      'GET /api/dashboard': dashboard({
        billsAtRisk: [
          {
            categoryId: 'rent',
            name: 'Rent',
            available: 50_000,
            needed: 100_000,
            short: 50_000,
            payments: [
              {
                recurringId: 'r1',
                name: 'Landlord',
                date: '2026-12-20',
                amount: -100_000,
                status: 'due',
              },
              {
                recurringId: 'r2',
                name: 'Agent fee',
                date: '2026-12-01',
                amount: -500,
                status: 'late',
              },
            ],
          },
        ],
      }),
    });
    renderApp('/');
    const onBudget = await screen.findByRole('table', { name: 'On budget accounts' });
    expect(await within(onBudget).findByText('£670.00')).toBeInTheDocument();
    expect(within(onBudget).getByRole('link', { name: 'Savings' })).toHaveAttribute(
      'href',
      '/transactions?accountId=acc-2',
    );
    expect(within(onBudget).getByRole('link', { name: 'Holiday' })).toHaveAttribute(
      'href',
      '/pots/acc-1/holiday',
    );
    expect(within(onBudget).queryByText('Stash')).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('table', { name: 'Tracking accounts' })).getAllByText('£200,000.00'),
    ).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'Old' })).not.toBeInTheDocument();

    expect(screen.getByText('Secret')).not.toBeVisible();
    expect(screen.getByText(/This pay period: 28 Nov to 27 Dec/)).toBeInTheDocument();
    const rent = screen.getByTestId('risk-Rent');
    expect(within(rent).getByText('£500.00 short')).toBeInTheDocument();
    expect(within(rent).getByText('Has £500.00 for £1,000.00 of bills')).toBeInTheDocument();
    expect(within(rent).getByText('Landlord, £1,000.00 on 20 Dec')).toBeInTheDocument();
    expect(within(rent).getByText('Overdue')).toBeInTheDocument();
  });

  it('lists payments coming up in the next week, and overdue ones until they’re seen', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/dashboard': dashboard({
        upcoming: [
          upcoming({
            recurringId: 'gym',
            name: 'Gym',
            date: '2026-12-10',
            amount: -3500,
            status: 'late',
          }),
          upcoming({
            recurringId: 'pay',
            name: 'Pay',
            date: '2026-12-18',
            amount: 250_000,
            status: 'due',
            usual: { amount: 250_000, categoryId: 'income', isSalary: true },
          }),
          upcoming({
            recurringId: 'phone',
            name: 'Phone',
            date: '2026-12-20',
            amount: null,
            status: 'due',
          }),
        ],
      }),
    });
    renderApp('/');
    const list = await screen.findByTestId('upcoming');
    expect(list).toHaveTextContent('10 DecGymOverdue, match or dismiss Gym, due 10 Dec-£35.00');
    await waitFor(() => {
      expect(list).toHaveTextContent('18 DecPayReady to Assign£2,500.00');
    });
    expect(list).toHaveTextContent('20 DecPhoneAny amount');
    expect(within(list).getAllByText('Overdue')).toHaveLength(1);
    expect(
      within(list)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label') ?? button.textContent),
    ).toEqual([
      'Overdue, match or dismiss Gym, due 10 Dec',
      'Change Gym, due 10 Dec',
      'Change Pay, due 18 Dec',
      'Change Phone, due 20 Dec',
    ]);
    expect(within(list).getByRole('link', { name: 'Gym' })).toHaveAttribute(
      'href',
      '/transactions?q=schedule%20%3D%20Gym',
    );
  });

  it('leaves out the cards with nothing to list, and says when there are no accounts', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/dashboard': dashboard() });
    renderApp('/');
    expect(await screen.findByText('Nothing scheduled in the next 7 days.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Bills at risk' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-section="bills"]')).toBeEmptyDOMElement();
    expect(screen.getByRole('heading', { name: 'Recent' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add one' })).toHaveAttribute(
      'href',
      '/settings/accounts',
    );
    expect(
      await screen.findByRole('link', { name: 'Read the getting started guide' }),
    ).toHaveAttribute('href', '/guide.html');
  });

  it('shows one of each, totals only one currency, and errors', async () => {
    mockApi({
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Euros', currency: 'EUR' })],
      'GET /api/dashboard': dashboard({
        period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
        billsAtRisk: [
          {
            categoryId: 'tax',
            name: 'Tax',
            available: -95_000,
            needed: 15_000,
            short: 15_000,
            payments: [
              {
                recurringId: 'r3',
                name: 'Council',
                date: '2026-12-21',
                amount: -15_000,
                status: 'due',
              },
            ],
          },
        ],
      }),
    });
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Bills at risk' })).toBeInTheDocument();
    expect(screen.getByText('This month: 1 Dec to 31 Dec')).toBeInTheDocument();
    expect(
      screen.getByText('Overspent by £950.00, with £150.00 of bills to pay'),
    ).toBeInTheDocument();
    const onBudget = screen.getByRole('table', { name: 'On budget accounts' });
    expect(within(onBudget).getAllByText(/£100.00|€100.00/)).toHaveLength(2);
  });

  it('reports errors', async () => {
    mockApi({
      'GET /api/accounts': { status: 500, body: { error: 'Accounts broke' } },
      'GET /api/dashboard': { status: 500, body: { error: 'Dashboard broke' } },
    });
    renderApp('/');
    expect(
      await screen.findByText('Couldn’t load what’s coming up', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('Couldn’t load your balances', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
  });
});
