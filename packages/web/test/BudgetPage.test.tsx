import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { addMonths, getCurrentMonth, formatMonth } from '@budget/core';
import { describe, expect, it, vi } from 'bun:test';
import { account, emptyBudget, mockApi, renderApp, pressOnceReady } from './support/harness.tsx';
import { month, budget, setup } from './support/budget-page.tsx';

const totals = () =>
  within(screen.getByRole('region', { name: 'Summary' }))
    .getAllByRole('definition')
    .map((each) => each.textContent);

describe('BudgetPage', () => {
  it('shows each category with what is assigned, spent and available', async () => {
    setup(budget());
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
    expect(await screen.findByText('Assigned too much')).toBeInTheDocument();
    expect(screen.getByText('£25.00 overspent last month')).toBeInTheDocument();
    expect(screen.getByText('1 needs a category')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 needs a category' })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = none and month = 2026-12')}`,
    );
  });

  it('says what overspending will come out of next month, until the month is over', async () => {
    const now = getCurrentMonth();
    const last = addMonths(now, -1);
    mockApi({
      [`GET /api/budget/${now}`]: budget({ month: now }),
      [`GET /api/budget/${last}`]: budget({ month: last }),
      'GET /api/accounts': [],
    });
    const { user } = renderApp(`/budget/${now}`);
    const warning = '£5.00 overspent';
    await user.click(await screen.findByText(warning));
    const next = formatMonth(addMonths(now, 1));
    const explanation = `Cover it from another category, or it comes out of Ready to Assign in ${next}.`;
    expect(await screen.findByText(explanation)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('heading', { name: formatMonth(last) })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText(warning)).not.toBeInTheDocument();
    });
  });

  it('keeps the last month in place, out of reach, until the next one has loaded', async () => {
    const january = Promise.withResolvers();
    mockApi({
      'GET /api/budget/2026-12': budget(),
      'GET /api/budget/2027-01': () => january.promise,
      'GET /api/budgets': [],
      'GET /api/accounts': [],
    });
    const { user } = renderApp(`/budget/${month}`);
    await screen.findByTestId('category-Rent');
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
    expect(screen.getByTestId('category-Rent').closest('[inert]')).not.toBeNull();
    january.resolve(budget({ month: '2027-01', readyToAssign: 700 }));
    expect(await screen.findByText('£7.00')).toBeInTheDocument();
    expect(screen.getByTestId('category-Rent').closest('[inert]')).toBeNull();
  });

  it('pluralises the uncategorised warning', async () => {
    setup(budget({ uncategorised: 3 }));
    renderApp(`/budget/${month}`);
    expect(await screen.findByText('3 need a category')).toBeInTheDocument();
  });

  it('assigns money when you press Enter or leave the field', async () => {
    let current = budget();
    const api = setup(() => current, {
      'PUT /api/budget/2026-12/categories/rent': ({ body }: { body: { amount: number } }) => {
        const [bills] = current.groups;
        current = budget({
          groups: [
            {
              ...bills,
              categories: bills!.categories.map((category) => (category.id === 'rent' ? { ...category, assigned: 125_000 } : category)),
            },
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
    await waitFor(() => {
      expect(api.sent('PUT', '/api/budget/2026-12/categories/rent')).toHaveLength(1);
    });
    expect(api.sent('PUT', '/api/budget/2026-12/categories/rent')[0]?.body).toEqual({ amount: 125_050 });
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
    const due = [{ recurringId: 'r', name: 'Rent', date: '2026-12-28', amount: -100_000, status: 'due' }];
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((category) => ({
              ...category,
              ...(category.id === 'power' && { scheduled, billsShort: 3500 }),
              ...(category.id === 'rent' && { scheduled: due }),
            })),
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

    const summary = () => within(power).getByRole('button', { name: /scheduled payments for Power$/ });
    expect(summary()).toHaveTextContent('3 scheduled, 2 to come, 1 overdue');
    await user.click(summary());
    expect(summary()).toHaveClass('plain-button', 'ant-popover-open');
    const rows = await screen.findAllByTestId('scheduled-payment');
    expect(rows.map((row) => row.textContent)).toEqual([
      '2 DecCleaner-£30.00Paid',
      '9 DecCleaner-£30.00Overdue',
      '20 DecWindow cleanerAny amountDue',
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
      user.click(await screen.findByRole('button', { name: (label) => label.startsWith(`What makes up activity in ${name}`) }));
    await screen.findByTestId('category-Power');
    expect(api.sent('GET', path.slice(4))).toHaveLength(0);

    await open('Power');
    const rows = await screen.findAllByTestId('activity');
    expect(rows.map((row) => row.textContent)).toEqual(['4 DecPower Co Current-£7.00', '2 DecBig shop Part of a splitCurrent£2.00']);
    expect(screen.getByText('Power, December 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Transactions' })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = Power and month = 2026-12')}`,
    );

    await open('Phone');
    expect(await screen.findByText('No transactions this month.')).toBeInTheDocument();
    await open('Rent');
    expect(await screen.findByText('Couldn’t load the transactions')).toBeInTheDocument();
  });

  it('says how much of a category’s activity was paid from cash set aside', async () => {
    const data = budget({ cashSetAside: 3000 });
    const [bills] = data.groups;
    const categories = bills!.categories.map((line) => (line.id === 'phone' ? { ...line, cashActivity: -450 } : line));
    const item = { id: 'a', date: '2026-12-04', payee: 'Kiosk', amount: -450, account: 'Cash', split: false };
    setup({ ...data, groups: [{ ...bills, categories }] }, { [`GET /api/budget/${month}/categories/phone/activity`]: [item] });
    const { user } = renderApp(`/budget/${month}`);
    await user.click(await screen.findByRole('button', { name: 'What makes up activity in Phone: -£4.50' }));
    expect(await screen.findByText(/^£4\.50 of this was in cash\./)).toBeInTheDocument();
    expect(within(screen.getByTestId('category-Phone')).getByText('£4.50 in cash')).toBeInTheDocument();
  });

  it('says what’s still in cash, by the category that pays for it, and goes to the account', async () => {
    const now = getCurrentMonth();
    const wallet = account({ id: 'wallet', name: 'Wallet', type: 'cash', balance: 2500, withdrawalsFrom: 'phone' });
    mockApi({ [`GET /api/budget/${now}`]: budget({ month: now, cashSetAside: 2500 }), 'GET /api/accounts': [account(), wallet] });
    const { user } = renderApp(`/budget/${now}`);
    expect(await screen.findByText(/£25\.00 still in cash/)).toBeInTheDocument();
    expect(within(screen.getByTestId('category-Phone')).getByText(/still in cash/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '£25.00 in cash, not in any category' }));
    expect(await screen.findByRole('link', { name: 'Go to Wallet' })).toHaveAttribute('href', '/transactions?accountId=wallet');
  });

  it('moves between the Assigned boxes with Enter and the arrow keys', async () => {
    setup(budget());
    const { user } = renderApp(`/budget/${month}`);
    const [rent, power, phone] = [
      await screen.findByLabelText('Assigned to Rent'),
      screen.getByLabelText('Assigned to Power'),
      screen.getByLabelText('Assigned to Phone'),
    ];
    await user.click(rent);
    await user.keyboard('{Enter}');
    expect(power).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(phone).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(rent).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(rent).not.toHaveFocus();
  });

  it('ticks everything between two rows with Shift, by the box or the row', async () => {
    setup(budget());
    const { user } = renderApp(`/budget/${month}`);
    await user.click(await screen.findByRole('checkbox', { name: 'Choose Rent' }));
    await user.keyboard('{Shift>}');
    await user.click(screen.getByRole('checkbox', { name: 'Choose Phone' }));
    expect(screen.getByRole('checkbox', { name: 'Choose Power' })).toBeChecked();
    await user.click(screen.getByTestId('category-Rent'));
    await user.keyboard('{/Shift}');
    for (const name of ['Rent', 'Power', 'Phone']) {
      expect(screen.getByRole('checkbox', { name: `Choose ${name}` })).not.toBeChecked();
    }
  });

  it('totals up the categories ticked, one at a time or a group at once', async () => {
    const [bills] = budget().groups;
    const rule = { kind: 'monthly', mode: 'add', amount: 5000, dueDate: null, repeat: true, every: 1, unit: 'month' };
    const lines: Record<string, Record<string, unknown>> = {
      rent: { surplus: 500, available: 12_000, target: 103_000, targetFunded: 100_000, targetRule: rule },
      power: { surplus: -300, target: 5000, targetLikely: 4000, targetRule: rule },
      phone: { surplus: null, target: 5000, targetRule: rule, targetSnoozed: true },
    };
    setup(
      budget({
        groups: [
          { ...bills, categories: bills!.categories.map((category) => ({ ...category, ...lines[category.id] })) },
          { ...bills, id: 'g2', name: 'Empty', categories: [] },
        ],
      }),
    );
    const { user } = renderApp(`/budget/${month}`);

    await user.click(await screen.findByRole('checkbox', { name: 'Choose Rent' }));
    expect(within(screen.getByRole('region', { name: 'Summary' })).getByText('1 chosen')).toBeInTheDocument();
    expect(totals()).toEqual(['£20.00', '£1,000.00', '-£900.00', '£120.00', '£30.00', '£5.00']);
    const all = screen.getByRole('checkbox', { name: 'Choose all of Bills' });
    expect(all).toBePartiallyChecked();

    await user.click(all);
    expect(all).toBeChecked();
    expect(screen.getByText('3 chosen')).toBeInTheDocument();
    expect(totals()).toEqual(['£20.00', '£1,000.00', '-£905.00', '£115.00', '£70.00', '£5.00']);

    await user.click(screen.getByRole('button', { name: 'Bills' }));
    expect(screen.getByText('3 chosen')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search categories'), 'power');
    await user.click(screen.getByRole('checkbox', { name: 'Choose Power' }));
    expect(screen.getByText('2 chosen')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByRole('region', { name: 'Summary' })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search categories'));
    expect(screen.getByRole('checkbox', { name: 'Choose all of Bills' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Choose all of Empty' })).toBeDisabled();
  });

  it('adds up the whole budget beside the table until something is ticked', async () => {
    setup(budget({ income: 250_000 }));
    const { user } = renderApp(`/budget/${month}`);
    const whole = await screen.findByRole('region', { name: 'Whole budget' });
    const lines = within(whole)
      .getAllByRole('term')
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(lines).toEqual([
      ['Income', '£2,500.00'],
      ['Left over from last month', '£0.00'],
      ['Assigned', '£1,000.00'],
      ['Activity', '-£905.00'],
      ['Available', '£95.00'],
      ['To add', '£0.00'],
      ['Overfunded', '–Not known'],
    ]);
    await user.click(screen.getByRole('checkbox', { name: 'Choose Rent' }));
    expect(screen.queryByRole('region', { name: 'Whole budget' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset overfunded' })).toBeDisabled();
  });

  it('resets only the ticked categories, once you confirm', async () => {
    const [bills] = budget().groups;
    const categories = bills!.categories.map((category) => ({ ...category, surplus: category.id === 'rent' ? 4000 : null }));
    const api = setup(budget({ groups: [{ ...bills, categories }] }), {
      [`POST /api/budget/${month}/reset-overfunded`]: { ok: true },
      [`POST /api/budget/${month}/reset-available`]: { ok: true },
    });
    const { user } = renderApp(`/budget/${month}`);
    await user.click(await screen.findByRole('checkbox', { name: 'Choose Rent' }));

    await user.click(screen.getByRole('button', { name: 'Reset overfunded' }));
    const overfunding = await screen.findByRole('dialog', { name: 'Reset overfunded in Rent?' });
    expect(overfunding).toHaveTextContent('£40.00 goes back to Ready to Assign');
    await user.click(within(overfunding).getByRole('button', { name: 'Reset' }));
    await waitFor(() => {
      expect(api.bodies('POST', `/api/budget/${month}/reset-overfunded`)).toEqual([{ categoryIds: ['rent'] }]);
    });

    await user.click(screen.getByRole('button', { name: 'Reset available' }));
    const available = await screen.findByRole('dialog', { name: 'Reset available in Rent?' });
    await user.click(within(available).getByRole('button', { name: 'Reset' }));
    await waitFor(() => {
      expect(api.bodies('POST', `/api/budget/${month}/reset-available`)).toEqual([{ categoryIds: ['rent'] }]);
    });
  });

  it('ticks a category or group by pressing its row, but not by pressing its controls', async () => {
    setup(budget());
    const { user } = renderApp(`/budget/${month}`);
    const rent = await screen.findByTestId('category-Rent');
    const box = within(rent).getByRole('checkbox', { name: 'Choose Rent' });
    await user.click(rent);
    expect(box).toBeChecked();
    await user.click(rent);
    expect(box).not.toBeChecked();

    await user.click(screen.getByLabelText('Assigned to Rent'));
    await user.click(screen.getByRole('button', { name: /target for Rent$/ }));
    await user.click(await screen.findByRole('dialog', { name: 'Add target for Rent' }));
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
    setup(budget());
    const { user } = renderApp(`/budget/${month}`);
    await user.click(await screen.findByRole('checkbox', { name: 'Choose Power' }));
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(summary).toHaveClass('below');
    const [activity, available] = within(summary).getAllByRole('definition').slice(2);
    expect(activity?.querySelector('.ant-typography-danger')).toBeNull();
    expect(available?.querySelector('.ant-typography-danger')).not.toBeNull();
  });

  it('collapses and expands a group, and remembers it on this device', async () => {
    setup(budget());
    const { unmount } = renderApp(`/budget/${month}`);
    const bills = await screen.findByRole('button', { name: 'Bills' });
    expect(bills).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(bills);
    expect(bills).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('category-Rent')).not.toBeInTheDocument();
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

    fireEvent.change(search, { target: { value: 'water' } });
    expect(screen.getByText('No categories match “water”.')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: '' } });
    expect(screen.queryByTestId('category-Rent')).not.toBeInTheDocument();
    expect(screen.getByTestId('category-Games')).toBeInTheDocument();
  });

  it('shows only categories with money available, also while searching, and remembers it', async () => {
    setup(budget());
    const { user, unmount } = renderApp(`/budget/${month}`);
    await user.click(await screen.findByRole('button', { name: 'Funded' }));
    expect(screen.getByRole('button', { name: 'Funded' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('category-Rent')).toBeInTheDocument();
    expect(screen.queryByTestId('category-Power')).not.toBeInTheDocument();
    expect(screen.queryByTestId('category-Phone')).not.toBeInTheDocument();
    unmount();

    renderApp(`/budget/${month}`);
    expect(await screen.findByTestId('category-Rent')).toBeInTheDocument();
    expect(screen.queryByTestId('category-Phone')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'phone' } });
    expect(screen.getAllByText('No funded categories match “phone”.')).not.toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Show all categories' }));
    expect(screen.getByTestId('category-Phone')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Funded' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('says when no category has money available', async () => {
    const [bills] = budget().groups;
    setup(budget({ groups: [{ ...bills, categories: bills!.categories.filter(({ name }) => name !== 'Rent') }] }));
    const { user } = renderApp(`/budget/${month}`);
    await user.click(await screen.findByRole('button', { name: 'Funded' }));
    expect(screen.getAllByText('No categories have money available this month.')).not.toHaveLength(0);
    expect(screen.queryByTestId('group-Bills')).not.toBeInTheDocument();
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
    expect(screen.getByRole('link', { name: 'Read the getting started guide' })).toHaveAttribute('href', '/guide.html');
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
    expect(await screen.findByText('Couldn’t load your budget')).toBeInTheDocument();
  });
});

describe('auto budget', () => {
  it('runs auto budget and says what it did', async () => {
    const pots = { live: true, plan: null, made: [] };
    const replies: unknown[] = [
      { id: 'run-1', assigned: 50_000, left: 0, pots },
      { assigned: 0, freed: 0, left: 100, pots },
      { assigned: 0, freed: 1500, left: 1500, pots },
      { assigned: 0, freed: 0, left: 0, pots: { error: 'Monzo is down' } },
      { status: 500, body: { error: 'Server fell over' } },
    ];
    const api = setup(budget(), { 'POST /api/budget/auto': () => replies.shift() });
    const { user } = renderApp(`/budget/${month}`);
    const button = await screen.findByRole('button', { name: 'Auto budget' });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    for (const message of [
      'Auto budget assigned £500.00',
      'Every payment and target is already funded',
      'Auto budget put £15.00 back in Ready to Assign',
      'There’s no money to assign',
      'Couldn’t sync pots: Monzo is down',
      'Server fell over',
    ]) {
      if (!message.startsWith('Couldn’t')) {
        await user.click(button);
      }
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
    expect(api.sent('POST', '/api/budget/auto')).toHaveLength(5);
    expect(localStorage.getItem('budget.lastAutoBudgetRun')).toBe('run-1');
    await waitFor(() => {
      expect(api.sent('GET', `/api/budget/${month}`).length).toBeGreaterThan(1);
    });
  }, 20_000);

  it('re-budgets: resets this month and the later ones, then runs auto budget', async () => {
    const order: string[] = [];
    const pots = { live: true, plan: null, made: [] };
    const api = setup(budget(), {
      [`POST /api/budget/${getCurrentMonth()}/reset-onwards`]: () => {
        order.push('reset');
        return { ok: true };
      },
      'POST /api/budget/auto': () => {
        order.push('auto');
        return { id: 'run-2', assigned: 1200, left: 0, pots };
      },
    });
    const { user } = renderApp(`/budget/${month}`);
    await pressOnceReady(user, 'Re-budget');
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(api.sent('POST', '/api/budget/auto')).toHaveLength(0);

    await pressOnceReady(user, 'Re-budget');
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/with everything assigned in later months.*Then runs auto budget to share it out again/),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Re-budget' }));
    expect(await screen.findByText('Auto budget assigned £12.00')).toBeInTheDocument();
    expect(order).toEqual(['reset', 'auto']);
    await waitFor(() => {
      expect(api.sent('GET', `/api/budget/${month}`).length).toBeGreaterThan(1);
    });
  });

  it('doesn’t run auto budget when re-budget couldn’t reset', async () => {
    const api = setup(budget(), {
      [`POST /api/budget/${getCurrentMonth()}/reset-onwards`]: { status: 500, body: { error: 'Database is down' } },
    });
    const { user } = renderApp(`/budget/${month}`);
    await pressOnceReady(user, 'Re-budget');
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Re-budget' }));
    expect(await screen.findByText('Database is down')).toBeInTheDocument();
    expect(api.sent('POST', '/api/budget/auto')).toHaveLength(0);
  });
});
