import type { PayeeSummary } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { account, closeDialog, mockApi, renderApp } from './harness.tsx';

const dashboard = (overrides: Record<string, unknown> = {}) => ({
  period: { from: '2026-11-28', to: '2026-12-27', fromPay: true },
  billsAtRisk: [],
  upcoming: [],
  toCategorise: [],
  month: '2026-12',
  ...overrides,
});

const toDo = (payee: string, extra: Record<string, unknown> = {}) => ({
  key: `tx-${payee}`,
  accountId: 'acc-1',
  importId: null,
  date: '2026-12-03',
  amount: -450,
  payee,
  memo: '',
  ...extra,
});

const suggestion = (name: string, lastDate: string, extra: Record<string, unknown> = {}) => ({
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

/** A payment coming up as its schedule has it. */
const upcoming = (payment: { date: string; amount: number | null; [field: string]: unknown }) => ({
  ...payment,
  due: payment.date,
  splits: [],
  usual: { amount: payment.amount, categoryId: null, isSalary: false },
});

describe('DashboardPage', () => {
  it('suggests schedules for recent payments that repeat, to set up or dismiss', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    let suggestions = [
      suggestion('Netflix', '2026-12-03'),
      suggestion('Octopus', '2026-12-10', { fixedAmount: false, amount: -5500, key: 'out:octopus:monthly:varies' }),
      suggestion('Old', '2026-11-01'),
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
    expect(netflix).toHaveTextContent(/4 payments since 3 Sept? 2026, last on 3 Dec 2026\. Next expected 3 Jan 2027\./);
    expect(within(screen.getByTestId('suggestion-Octopus')).getByText('(varies)')).toBeInTheDocument();
    // Only payments from the last two weeks show here.
    expect(screen.queryByTestId('suggestion-Old')).not.toBeInTheDocument();

    await user.click(within(screen.getByTestId('suggestion-Octopus')).getByRole('button', { name: 'Dismiss Octopus' }));
    await waitFor(() => expect(screen.queryByTestId('suggestion-Octopus')).not.toBeInTheDocument());
    expect(api.sent('POST', '/api/recurring/suggestions/dismiss')[0]?.body).toEqual({ key: 'out:octopus:monthly:varies' });

    await user.click(within(netflix).getByRole('button', { name: 'Schedule it' }));
    const form = await screen.findByRole('form', { name: 'Scheduled transaction' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Netflix');
    expect(within(form).getByLabelText('Date of one payment')).toHaveValue('2026-12-03');
    expect(within(form).getByLabelText('Next payment')).toHaveValue('2027-01-03');
    await user.click(within(form).getByRole('button', { name: 'Save scheduled transaction' }));
    await waitFor(() => expect(api.sent('POST', '/api/recurring')[0]?.body).toMatchObject({ name: 'Netflix', amount: -1099 }));
    vi.useRealTimers();
  }, 30_000);

  it('shows balances, what needs a category and bills at risk', async () => {
    mockApi({
      'GET /api/accounts': [
        account(),
        account({ id: 'acc-2', name: 'Savings', balance: 50000 }),
        account({ id: 'acc-3', name: 'House', onBudget: false, balance: 20000000 }),
        account({ id: 'acc-4', name: 'Old', closed: true }),
        account({ id: 'acc-5', name: 'Secret', hidden: true }),
        account({ id: 'pot-1', name: 'Holiday', balance: 7000, pot: { accountId: 'acc-1', potId: 'holiday' } }),
        account({ id: 'pot-2', name: 'Stash', balance: 9900, pot: { accountId: 'acc-1', potId: 'stash' } }),
      ],
      // Pots left out of the sidebar are left out here too.
      'GET /api/pots/all': { accounts: [], hiddenPotIds: ['stash'] },
      'GET /api/dashboard': dashboard({
        toCategorise: [
          ...['Cafe', 'Bakery', 'Florist', 'Garage', 'Market'].map((payee) => toDo(payee)),
          toDo('Card shop', { key: 'pending:acc-1:p1', importId: 'p1', date: '2026-12-13' }),
        ],
        billsAtRisk: [
          {
            categoryId: 'rent',
            name: 'Rent',
            available: 50000,
            needed: 100000,
            short: 50000,
            payments: [
              { recurringId: 'r1', name: 'Landlord', date: '2026-12-20', amount: -100000, status: 'due' },
              { recurringId: 'r2', name: 'Agent fee', date: '2026-12-01', amount: -500, status: 'late' },
            ],
          },
        ],
      }),
    });
    renderApp('/');
    const onBudget = await screen.findByRole('table', { name: 'On budget accounts' });
    expect(await within(onBudget).findByText('£670.00')).toBeInTheDocument();
    expect(within(onBudget).getByRole('link', { name: 'Savings' })).toHaveAttribute('href', '/transactions?accountId=acc-2');
    expect(within(onBudget).getByRole('link', { name: 'Holiday' })).toHaveAttribute('href', '/pots/acc-1/holiday');
    expect(within(onBudget).queryByText('Stash')).not.toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Tracking accounts' })).getAllByText('£200,000.00')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'Old' })).not.toBeInTheDocument();

    // A row each, up to five, then the way to the rest.
    const toCategorise = await screen.findByTestId('to-categorise');
    expect(
      within(toCategorise)
        .getAllByRole('link', { name: /^Categorise (?!all)/ })
        .map((link) => link.getAttribute('aria-label')),
    ).toEqual(['Categorise Cafe', 'Categorise Bakery', 'Categorise Florist', 'Categorise Garage', 'Categorise Market']);
    expect(within(toCategorise).getByRole('link', { name: 'Categorise Cafe' })).toHaveAttribute('href', '/categorise/tx-Cafe');
    expect(within(toCategorise).getAllByText('-£4.50')).toHaveLength(5);
    expect(within(toCategorise).getByRole('link', { name: 'Categorise all 6' })).toHaveAttribute('href', '/categorise');
    expect(within(toCategorise).queryByText('Card shop')).not.toBeInTheDocument();
    expect(screen.queryByText('Secret')).not.toBeInTheDocument();
    expect(screen.getByText(/This pay period: 28 Nov 2026 to 27 Dec 2026/)).toBeInTheDocument();
    const rent = screen.getByTestId('risk-Rent');
    expect(within(rent).getByText('£500.00 short')).toBeInTheDocument();
    expect(within(rent).getByText('Has £500.00 for £1,000.00 of bills')).toBeInTheDocument();
    expect(within(rent).getByText('Landlord, £1,000.00 on 20 Dec 2026')).toBeInTheDocument();
    expect(within(rent).getByText('Late')).toBeInTheDocument();
  });

  it('lists payments coming up in the next week, and overdue ones until they’re seen', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/dashboard': dashboard({
        upcoming: [
          upcoming({ recurringId: 'gym', name: 'Gym', date: '2026-12-10', amount: -3500, status: 'late' }),
          upcoming({ recurringId: 'pay', name: 'Pay', date: '2026-12-18', amount: 250000, status: 'due' }),
          upcoming({ recurringId: 'phone', name: 'Phone', date: '2026-12-20', amount: null, status: 'due' }),
        ],
      }),
    });
    renderApp('/');
    const list = await screen.findByTestId('upcoming');
    expect(list).toHaveTextContent('10 Dec 2026GymOverdue-£35.00');
    expect(list).toHaveTextContent('18 Dec 2026Pay£2,500.00');
    expect(list).toHaveTextContent('20 Dec 2026PhoneAny amount');
    expect(within(list).getAllByText('Overdue')).toHaveLength(1);
    expect(
      within(list)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      'Match or dismiss Gym, due 10 Dec 2026',
      'Change Gym, due 10 Dec 2026',
      'Change Pay, due 18 Dec 2026',
      'Change Phone, due 20 Dec 2026',
    ]);
    expect(within(list).getByRole('link', { name: 'Gym' })).toHaveAttribute('href', '/transactions?q=schedule%20%3D%20Gym');
  });

  it('leaves out the cards with nothing to list, and says when there are no accounts', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/dashboard': dashboard() });
    renderApp('/');
    expect(await screen.findByText('Nothing scheduled in the next 7 days.')).toBeInTheDocument();
    for (const title of ['To categorise', 'Bills at risk']) expect(screen.queryByRole('heading', { name: title })).not.toBeInTheDocument();
    // Still switched on, but with nothing in them they take up no room.
    for (const id of ['uncategorised', 'bills']) expect(document.querySelector(`[data-section="${id}"]`)).toBeEmptyDOMElement();
    expect(screen.getByRole('link', { name: 'Add one' })).toHaveAttribute('href', '/accounts');
  });

  it('shows one of each, totals only one currency, and errors', async () => {
    mockApi({
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Euros', currency: 'EUR' })],
      'GET /api/dashboard': dashboard({
        period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
        toCategorise: [toDo('Cafe')],
        billsAtRisk: [
          {
            categoryId: 'tax',
            name: 'Tax',
            available: -95000,
            needed: 15000,
            short: 15000,
            payments: [{ recurringId: 'r3', name: 'Council', date: '2026-12-21', amount: -15000, status: 'due' }],
          },
        ],
      }),
    });
    renderApp('/');
    expect(await screen.findByRole('link', { name: 'Categorise Cafe' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Categorise all/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'To categorise' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bills at risk' })).toBeInTheDocument();
    expect(screen.getByText('This month: 1 Dec 2026 to 31 Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('Overspent by £950.00, with £150.00 of bills to pay')).toBeInTheDocument();
    const onBudget = screen.getByRole('table', { name: 'On budget accounts' });
    expect(within(onBudget).getAllByText(/£100.00|€100.00/)).toHaveLength(2);
  });

  it('reports errors', async () => {
    mockApi({
      'GET /api/accounts': { status: 500, body: { error: 'Accounts broke' } },
      'GET /api/dashboard': { status: 500, body: { error: 'Dashboard broke' } },
    });
    renderApp('/');
    expect(await screen.findByText('Dashboard broke', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText('Accounts broke', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('marks a pending payment as pending', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/dashboard': dashboard({ toCategorise: [toDo('Card shop', { key: 'pending:acc-1:p1', importId: 'p1' })] }),
    });
    renderApp('/');
    const row = await screen.findByTestId('to-categorise');
    expect(within(row).getByText(/Pending/)).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Categorise Card shop' })).toHaveAttribute(
      'href',
      `/categorise/${encodeURIComponent('pending:acc-1:p1')}`,
    );
  });
});

describe('PayeesPage', () => {
  const payees = [
    { name: 'Tesco', count: 10, lastDate: '2026-12-10', renamedFrom: 2, tags: ['shop'] },
    { name: 'TESCO STORES 123', count: 3, lastDate: '2026-12-01', renamedFrom: 0, tags: [] },
    { name: 'Tesco Express', count: 1, lastDate: '2026-11-01', renamedFrom: 1, tags: [] },
    { name: 'Coffee', count: 1, lastDate: '2026-11-01', renamedFrom: 0, tags: ['cafe'] },
  ];

  it('shows a screenful of payees at a time, starting again for each search', async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({
      name: `Payee ${String(index).padStart(2, '0')}`,
      count: 1,
      lastDate: '2026-12-01',
      renamedFrom: 0,
      tags: [],
    }));
    mockApi({ 'GET /api/payees': many });
    const { user } = renderApp('/payees');
    expect(await screen.findByTestId('payee-Payee 24')).toBeInTheDocument();
    expect(screen.queryByTestId('payee-Payee 25')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByTestId('payee-Payee 49')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByTestId('payee-Payee 59')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    // A search shows its first screenful.
    await user.type(screen.getByLabelText('Search payees'), 'payee');
    expect(screen.queryByTestId('payee-Payee 25')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument();
  });

  it('finds payees by their tags as well as their names', async () => {
    mockApi({ 'GET /api/payees': payees });
    const { user } = renderApp('/payees');
    await user.type(await screen.findByLabelText('Search payees'), 'caf');
    expect(screen.getByTestId('payee-Coffee')).toBeInTheDocument();
    expect(screen.queryByTestId('payee-Tesco')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search payees'));
    await user.type(screen.getByLabelText('Search payees'), 'SHOP');
    expect(screen.getByTestId('payee-Tesco')).toBeInTheDocument();
    expect(screen.queryByTestId('payee-Coffee')).not.toBeInTheDocument();
  });

  it('tags payees, suggesting the tags others have', async () => {
    let refuse = false;
    const api = mockApi({
      'GET /api/payees': payees,
      'PUT /api/payees/tags': () => (refuse ? { status: 400, body: { error: 'No' } } : { payee: 'Tesco', tags: [] }),
    });
    const { user } = renderApp('/payees');
    const tags = (await screen.findByLabelText('Tags for TESCO STORES 123', { selector: 'input' })) as HTMLElement;
    await user.type(tags, 'ca');
    await user.click(await screen.findByRole('option', { name: 'cafe' }));
    await waitFor(() => expect(api.sent('PUT', '/api/payees/tags')[0]?.body).toEqual({ payee: 'TESCO STORES 123', tags: ['cafe'] }));
    await user.type(tags, '#Bar,');
    // Tidied: lower case, without the #.
    await waitFor(() => expect(api.sent('PUT', '/api/payees/tags')[1]?.body.tags).toContain('bar'));
    // Refused, the tags go back to what they were.
    refuse = true;
    await user.type(screen.getByLabelText('Tags for Coffee', { selector: 'input' }), 'late,');
    expect(await screen.findByText('No')).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByTestId('payee-Coffee')).queryByText('late')).not.toBeInTheDocument());
  });

  it('suggests payees to merge, merging one in a tap or leaving it be', async () => {
    const [tesco, stores, express, coffee] = payees as [PayeeSummary, PayeeSummary, PayeeSummary, PayeeSummary];
    const groups = [
      [tesco, stores, express],
      ...Array.from({ length: 6 }, (_, index) => [
        { ...coffee, name: `Cafe ${index}` },
        { ...coffee, name: `CAFE ${index} LTD` },
      ]),
    ];
    const dismissed: string[] = [];
    const api = mockApi({
      'GET /api/payees': payees,
      'GET /api/payees/similar': () => groups.filter((group) => !dismissed.includes(group[0]?.name as string)),
      'POST /api/payees/not-same': ({ body }: { body: { payees?: string[]; payee?: string; others: string[] } }) => {
        if (body.payees) dismissed.push(body.payees[0] as string);
        else if (body.payee === 'Tesco Express') groups[0] = groups[0]?.slice(0, 2) as PayeeSummary[];
        else dismissed.push(body.others[0] as string);
        return { ok: true };
      },
      'POST /api/payees/merge': { renamed: 4, rules: [] },
    });
    const { user } = renderApp('/payees');
    await user.click(await screen.findByRole('button', { name: /Check for duplicates/ }));
    const list = await screen.findByRole('list', { name: 'Payees to merge' });
    expect(screen.getByText('7 payees may have more than one name')).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    await user.click(within(list).getByRole('button', { name: 'Show all 7' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(7);

    await user.click(within(within(list).getByRole('listitem', { name: 'Cafe 0' })).getByRole('button', { name: /Not the same/ }));
    await waitFor(() => expect(api.sent('POST', '/api/payees/not-same')[0]?.body).toEqual({ payees: ['Cafe 0', 'CAFE 0 LTD'] }));
    expect(within(list).queryByRole('listitem', { name: 'Cafe 0' })).not.toBeInTheDocument();

    // Leaving one name out keeps the rest; leaving out all but one drops the suggestion.
    await user.click(within(list).getByLabelText('Leave CAFE 1 LTD out'));
    await waitFor(() => expect(api.sent('POST', '/api/payees/not-same')[1]?.body).toEqual({ payee: 'CAFE 1 LTD', others: ['Cafe 1'] }));
    expect(within(list).queryByRole('listitem', { name: 'Cafe 1' })).not.toBeInTheDocument();
    await user.click(within(list).getByLabelText('Leave Tesco Express out'));
    await waitFor(() =>
      expect(api.sent('POST', '/api/payees/not-same')[2]?.body).toEqual({ payee: 'Tesco Express', others: ['Tesco', 'TESCO STORES 123'] }),
    );
    expect(within(within(list).getByRole('listitem', { name: 'Tesco' })).queryByText('Tesco Express')).not.toBeInTheDocument();

    await user.click(within(within(list).getByRole('listitem', { name: 'Tesco' })).getByRole('button', { name: /Merge/ }));
    const form = await screen.findByRole('form', { name: 'Merge payees' });
    expect(within(form).getByText('Merging Tesco, TESCO STORES 123.')).toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/payees/merge')[0]?.body).toEqual({
        payees: ['Tesco', 'TESCO STORES 123'],
        name: 'Tesco',
        addRules: true,
      }),
    );
  });

  it('checks for duplicates only when asked, and again each time you ask', async () => {
    let similar: unknown = [];
    const api = mockApi({ 'GET /api/payees': payees, 'GET /api/payees/similar': () => similar });
    const { user } = renderApp('/payees');
    await screen.findByTestId('payee-Tesco');
    const check = screen.getByRole('button', { name: /Check for duplicates/ });
    expect(api.sent('GET', '/api/payees/similar')).toHaveLength(0);

    await user.click(check);
    expect(await screen.findByText('No duplicates found.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Payees to merge' })).not.toBeInTheDocument();
    expect(api.sent('GET', '/api/payees/similar')).toHaveLength(1);

    similar = [payees.slice(0, 2)];
    await user.click(check);
    expect(await screen.findByText('1 payee may have more than one name')).toBeInTheDocument();
    expect(screen.queryByText('No duplicates found.')).not.toBeInTheDocument();

    similar = { status: 500, body: { error: 'Check broke' } };
    await user.click(check);
    expect(await screen.findByText('Check broke')).toBeInTheDocument();
  });

  it('searches, then merges the payees chosen', async () => {
    const api = mockApi({
      'GET /api/payees': payees,
      'POST /api/payees/merge': { renamed: 4, rules: [{ id: 'a' }, { id: 'b' }] },
    });
    const { user } = renderApp('/payees');
    expect(within(await screen.findByTestId('payee-Tesco')).getByText('2 rules rename to this')).toBeInTheDocument();
    expect(within(screen.getByTestId('payee-Tesco Express')).getByText('A rule renames to this')).toBeInTheDocument();
    const merge = screen.getByRole('button', { name: 'Merge payees' });
    expect(merge).toBeDisabled();

    await user.type(screen.getByLabelText('Search payees'), 'tesco');
    expect(screen.queryByTestId('payee-Coffee')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Choose TESCO STORES 123'));
    await user.click(screen.getByLabelText('Choose Tesco'));
    await user.click(screen.getByLabelText('Choose Tesco Express'));
    await user.click(screen.getByLabelText('Choose Tesco Express'));
    await user.click(screen.getByRole('button', { name: 'Merge 2 payees' }));
    const form = await screen.findByRole('form', { name: 'Merge payees' });
    // The most used is suggested.
    expect(within(form).getByLabelText(/Name to keep/, { selector: 'input' })).toHaveValue('Tesco');
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/payees/merge')[0]?.body).toEqual({
        payees: ['Tesco', 'TESCO STORES 123'],
        name: 'Tesco',
        addRules: true,
      }),
    );
    expect(await screen.findByText('Renamed 4 transactions to Tesco and added a rule')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Merge payees' })).not.toBeInTheDocument());
    expect(screen.getByLabelText('Choose Tesco')).not.toBeChecked();

    await user.clear(screen.getByLabelText('Search payees'));
    await user.type(screen.getByLabelText('Search payees'), 'nothing');
    expect(screen.getByText('No payees match.')).toBeInTheDocument();
  });

  it('merges without rules, to a new name, and reports errors', async () => {
    let reply: unknown = { renamed: 1, rules: [{ id: 'a' }] };
    const api = mockApi({ 'GET /api/payees': payees, 'POST /api/payees/merge': () => reply });
    const { user } = renderApp('/payees');
    await user.click(await screen.findByLabelText('Choose Coffee'));
    await user.click(screen.getByLabelText('Choose Tesco Express'));
    await user.click(screen.getByRole('button', { name: 'Merge 2 payees' }));
    let form = await screen.findByRole('form', { name: 'Merge payees' });
    const name = within(form).getByLabelText(/Name to keep/, { selector: 'input' });
    expect(name).toHaveValue('Tesco Express');
    await user.clear(name);
    expect(within(form).getByRole('button', { name: 'Merge' })).toBeDisabled();
    await user.type(name, 'Costa');
    await user.click(within(form).getByLabelText(/Add a rule/));
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/payees/merge')[0]?.body).toEqual({
        payees: ['Tesco Express', 'Coffee'],
        name: 'Costa',
        addRules: false,
      }),
    );
    expect(await screen.findByText('Renamed 1 transaction to Costa and added a rule')).toBeInTheDocument();

    reply = { status: 400, body: { error: 'Nope' } };
    await user.click(screen.getByLabelText('Choose Coffee'));
    await user.click(screen.getByLabelText('Choose Tesco'));
    await user.click(screen.getByRole('button', { name: 'Merge 2 payees' }));
    form = await screen.findByRole('form', { name: 'Merge payees' });
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
    reply = { renamed: 2, rules: [] };
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    expect(await screen.findByText('Renamed 2 transactions to Tesco')).toBeInTheDocument();
    // Closing without merging keeps the choice.
    await user.click(screen.getByLabelText('Choose Coffee'));
    await user.click(screen.getByLabelText('Choose Tesco'));
    await user.click(screen.getByRole('button', { name: 'Merge 2 payees' }));
    await screen.findByRole('form', { name: 'Merge payees' });
    await closeDialog(user);
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Merge payees' })).not.toBeInTheDocument());
    expect(screen.getByLabelText('Choose Coffee')).toBeChecked();
  }, 20_000);

  it('says when there are no payees, and shows errors', async () => {
    mockApi({ 'GET /api/payees': [] });
    const { unmount } = renderApp('/payees');
    expect(await screen.findByText('No payees yet.')).toBeInTheDocument();
    unmount();
    mockApi({ 'GET /api/payees': { status: 500, body: { error: 'Payees broke' } } });
    renderApp('/payees');
    expect(await screen.findByText('Payees broke', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
