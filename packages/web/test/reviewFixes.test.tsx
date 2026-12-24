import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { evaluateMoneyInput } from '../src/format.ts';
import { assignInBudget, moveInBudget, partlyFundedBy, shownGroups } from '../src/pages/BudgetPage.tsx';
import { deleteWarning } from '../src/pages/transactions/rows.tsx';
import { account, choose, clearSelect, closeDialog, emptyBudget, mockApi, page, renderApp } from './harness.tsx';

const line = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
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
  ...extra,
});
const budget = (month: string, categories: ReturnType<typeof line>[]) => ({
  ...emptyBudget(month),
  readyToAssign: 1000,
  groups: [{ id: 'g1', name: 'Bills', assigned: 0, activity: 0, available: 0, categories }],
});

describe('amounts typed as changes or sums', () => {
  it('adds, takes away, and works out sums', () => {
    expect(evaluateMoneyInput('+50', 10000)).toBe(15000);
    expect(evaluateMoneyInput('-2.50', 10000)).toBe(9750);
    expect(evaluateMoneyInput('120+35.50', 0)).toBe(15550);
    expect(evaluateMoneyInput('40*3-10/4', 0)).toBe(11750);
    expect(evaluateMoneyInput('£1,000', 5)).toBe(100000);
    expect(evaluateMoneyInput(' ', 5)).toBe(0);
    expect(evaluateMoneyInput('1/0', 5)).toBeNull();
    expect(evaluateMoneyInput('abc', 5)).toBeNull();
    expect(evaluateMoneyInput('1++2', 5)).toBeNull();
  });

  it('puts the amount back on Escape', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [line('rent', 'Rent', { assigned: 5000, available: 5000 })]),
      'GET /api/accounts': [],
    });
    const { user } = renderApp('/budget/2026-12');
    const rent = await screen.findByLabelText('Assigned to Rent');
    await user.click(rent);
    await user.keyboard('999{Escape}');
    expect(rent).toHaveValue('50.00');
  });

  it('leaves a negative amount alone when you only pass through it', async () => {
    const api = mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [line('rent', 'Rent', { assigned: -5000, available: 0 })]),
      'GET /api/accounts': [],
    });
    const { user } = renderApp('/budget/2026-12');
    const rent = await screen.findByLabelText('Assigned to Rent');
    await user.click(rent);
    await user.keyboard('{Enter}');
    expect(rent).toHaveValue('-50.00');
    // Typed another way, it's still what it was.
    await user.click(rent);
    await user.keyboard('+0{Enter}');
    expect(rent).toHaveValue('-50.00');
    expect(api.requests.filter((request) => request.method !== 'GET')).toEqual([]);
  });
});

describe('the budget', () => {
  it('moves money between categories in the cached budget', () => {
    const month = budget('2026-12', [line('rent', 'Rent', { assigned: 100, available: 100 })]) as never;
    const moved = moveInBudget(month, { fromCategoryId: 'rent', toCategoryId: 'gone', amount: 40 });
    expect(moved.groups[0]!.categories[0]).toMatchObject({ assigned: 60, available: 60 });
  });

  it('leaves hidden categories out of the groups and their totals, whatever they hold', () => {
    const group = (id: string, categories: ReturnType<typeof line>[]) => ({
      id,
      name: id,
      assigned: 999,
      activity: 999,
      available: 999,
      categories,
    });
    const groups = shownGroups([
      group('mixed', [
        line('rent', 'Rent', { assigned: 500, activity: -200, available: 300 }),
        line('power', 'Power', { assigned: 100, activity: -150, available: -50 }),
        line('old', 'Old', { hidden: true, assigned: 40, activity: -10, available: 30 }),
      ]),
      group('all hidden', [line('gone', 'Gone', { hidden: true, available: -700 })]),
      group('empty', []),
    ] as never);
    expect(groups.map((shown) => shown.id)).toEqual(['mixed', 'empty']);
    expect(groups[0]).toMatchObject({ assigned: 600, activity: -350, available: 250 });
    expect(groups[0]!.categories.map((category) => category.id)).toEqual(['rent', 'power']);
    expect(groups[1]).toMatchObject({ assigned: 0, activity: 0, available: 0 });
  });

  it('doesn’t show a hidden category that still has money', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [
        line('rent', 'Rent', { available: 500 }),
        line('water', 'Water', { hidden: true, available: 300 }),
      ]),
      'GET /api/accounts': [],
    });
    renderApp('/budget/2026-12');
    expect(await screen.findByTestId('category-Rent')).toBeInTheDocument();
    expect(screen.queryByTestId('category-Water')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('group-Bills')).getByText('£5.00')).toBeInTheDocument();
  });

  it('doesn’t warn about bills in months that are over', () => {
    const bill = { name: 'Rent', date: '2025-01-20', amount: -5000, recurringId: 'r1', paid: false };
    const past = budget('2025-01', [line('rent', 'Rent', { scheduled: [bill] })]);
    expect(assignInBudget(past as never, 'rent', 100).groups[0]!.categories[0]!.billsShort).toBe(0);
  });

  it('leaves bills after pay day out of what a category is short as you assign', () => {
    const bills = ['2099-01-10', '2099-01-20'].map((date) => ({ name: 'Rent', date, amount: -5000, recurringId: 'r1', status: 'due' }));
    const later = { ...budget('2099-01', [line('rent', 'Rent', { scheduled: bills })]), billsUntil: '2099-01-15' };
    expect(assignInBudget(later as never, 'rent', 1000).groups[0]!.categories[0]!.billsShort).toBe(4000);
    // Nor does what's still owed before the month count towards its bills.
    const owing = { ...budget('2099-01', [line('rent', 'Rent', { scheduled: bills, owedBefore: 700 })]), billsUntil: '2099-01-15' };
    expect(assignInBudget(owing as never, 'rent', 1000).groups[0]!.categories[0]!.billsShort).toBe(4700);
  });

  it('counts what you assign towards the target straight away', () => {
    const month = budget('2099-01', [line('food', 'Food', { target: 5000, targetFunded: 1000, assigned: 1000, available: 1000 })]);
    expect(assignInBudget(month as never, 'food', 5000).groups[0]!.categories[0]!.targetFunded).toBe(5000);
  });

  it('says how much more a partly funded category needs', () => {
    const bill = { name: 'Rent', date: '2099-01-20', amount: -5000, recurringId: 'r1', status: 'due' };
    const needs = (extra: Record<string, unknown>, month = '2099-01') => partlyFundedBy(line('a', 'A', extra) as never, month);
    expect(needs({ available: 2000, target: 5000, targetFunded: 2000 })).toBe(3000);
    expect(needs({ available: 5000, target: 5000, targetFunded: 5000 })).toBe(0);
    expect(needs({ available: 2000, scheduled: [bill] })).toBe(3000);
    // The larger of the two, as the same money can do both.
    expect(needs({ available: 2000, target: 2500, targetFunded: 2000, scheduled: [bill] })).toBe(3000);
    expect(needs({ available: 5000, scheduled: [bill] })).toBe(0);
    // What's left over from the month before is for that month's bills.
    expect(needs({ available: 5000, leftoverNotCounted: 5000, scheduled: [bill] })).toBe(5000);
    // A month still to come goes by what its target will likely ask.
    expect(needs({ available: 2000, target: 5000, targetLikely: 3000, targetFunded: 2000 })).toBe(1000);
    expect(needs({ available: 0, target: 5000 })).toBe(0);
    expect(needs({ available: 2000, scheduled: [{ ...bill, date: '2025-01-20' }] }, '2025-01')).toBe(0);
  });

  it('shows partly funded categories in yellow and funded ones in green', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [
        line('food', 'Food', { target: 5000, targetFunded: 2000, available: 2000 }),
        line('fun', 'Fun', { target: 5000, targetFunded: 5000, available: 5000 }),
      ]),
      'GET /api/accounts': [],
    });
    renderApp('/budget/2026-12');
    const food = within(await screen.findByTestId('category-Food')).getByTestId('available');
    expect(food).toHaveClass('ant-tag-gold');
    expect(food).toHaveAttribute('title', 'Partly funded: needs £30.00 more');
    expect(within(screen.getByTestId('category-Fun')).getByTestId('available')).toHaveClass('ant-tag-green');
  });

  it('covers overspending from another category, and moves spare money elsewhere', async () => {
    let saved = budget('2026-12', [
      line('rent', 'Rent', { assigned: 10000, available: 10000 }),
      line('power', 'Power', { activity: -500, available: -500 }),
      line('old', 'Old', { hidden: true }),
    ]);
    const api = mockApi({
      'GET /api/budget/2026-12': () => saved,
      'GET /api/accounts': [],
      'POST /api/budget/2026-12/move': ({ body }: { body: { fromCategoryId: string; toCategoryId: string; amount: number } }) => {
        saved = moveInBudget(saved as never, body) as never;
        return { ok: true };
      },
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: 'Move money for Power' }));
    expect(await screen.findByText('Cover Power’s overspending')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount to move')).toHaveValue('5.00');
    // Without a category to take it from, nothing moves.
    await user.click(screen.getByRole('button', { name: 'Move' }));
    expect(screen.getByText('Enter an amount and choose a category.')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Take it from', { selector: 'input' }));
    // Hidden ones are left off the budget, but can still be picked.
    expect(await screen.findByRole('option', { name: /^Old/ })).toBeInTheDocument();
    expect(screen.queryByTestId('category-Old')).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'Rent (£100.00)' }));
    await user.click(screen.getByRole('button', { name: 'Move' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/budget/2026-12/move')[0]?.body).toEqual({ fromCategoryId: 'rent', toCategoryId: 'power', amount: 500 }),
    );
    await waitFor(() => expect(within(screen.getByTestId('category-Power')).getByTestId('available')).toHaveTextContent('£0.00'));

    await user.click(screen.getByRole('button', { name: 'Move money for Rent' }));
    expect(await screen.findByText('Move money from Rent')).toBeInTheDocument();
    const amount = screen.getByLabelText('Amount to move');
    await user.clear(amount);
    await user.type(amount, '20');
    await user.click(screen.getByLabelText('Move it to', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: /^Power/ }));
    await user.click(screen.getByRole('button', { name: 'Move' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/budget/2026-12/move')[1]?.body).toEqual({
        fromCategoryId: 'rent',
        toCategoryId: 'power',
        amount: 2000,
      }),
    );
  }, 20_000);

  it('puts everything assigned in a month back in Ready to Assign', async () => {
    let saved = budget('2026-12', [line('rent', 'Rent', { assigned: 5000, available: 5000 })]);
    const api = mockApi({
      'GET /api/budget/2026-12': () => saved,
      'GET /api/accounts': [],
      'POST /api/budget/2026-12/reset': () => {
        saved = assignInBudget(saved as never, 'rent', 0) as never;
        return { ok: true };
      },
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: 'Reset' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Reset assigned' }));
    expect(await screen.findByText('Put everything assigned in December 2026 back in Ready to Assign?')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset' }));
    expect(await screen.findByLabelText('Assigned to Rent')).toHaveValue('0.00');
    await waitFor(() => expect(api.sent('POST', '/api/budget/2026-12/reset')).toHaveLength(1));
  });

  it('puts the money a month hasn’t spent back in Ready to Assign', async () => {
    let saved = budget('2026-12', [
      line('rent', 'Rent', { assigned: 5000, activity: -3000, available: 2000 }),
      line('power', 'Power', { assigned: 1000, activity: -1500, available: -500 }),
    ]);
    const api = mockApi({
      'GET /api/budget/2026-12': () => saved,
      'GET /api/accounts': [],
      'POST /api/budget/2026-12/reset-available': () => {
        saved = assignInBudget(saved as never, 'rent', 3000) as never;
        return { ok: true };
      },
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: 'Reset' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Reset available' }));
    expect(await screen.findByText('Put the money not yet spent in December 2026 back in Ready to Assign?')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset' }));
    expect(await screen.findByLabelText('Assigned to Rent')).toHaveValue('30.00');
    expect(screen.getByLabelText('Assigned to Power')).toHaveValue('10.00');
    await waitFor(() => expect(api.sent('POST', '/api/budget/2026-12/reset-available')).toHaveLength(1));
  });

  it('refuses to move money that isn’t there, before asking the server', async () => {
    const api = mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [
        line('rent', 'Rent', { available: 0 }),
        line('power', 'Power', { activity: -500, available: -500 }),
        line('fun', 'Fun', { assigned: 200, available: 200 }),
      ]),
      'GET /api/accounts': [],
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: 'Move money for Rent' }));
    await user.clear(await screen.findByLabelText('Amount to move'));
    await user.type(screen.getByLabelText('Amount to move'), '20');
    await user.click(screen.getByLabelText('Move it to', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: /^Ready to Assign/ }));
    await user.click(screen.getByRole('button', { name: 'Move' }));
    expect(await screen.findByText('Rent only has £0.00 to move.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Move money for Power' }));
    await user.click(await screen.findByLabelText('Take it from', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Fun (£2.00)' }));
    await user.click(screen.getAllByRole('button', { name: 'Move' }).at(-1) as HTMLElement);
    expect(await screen.findByText('Fun only has £2.00 to move.')).toBeInTheDocument();
    expect(api.sent('POST', '/api/budget/2026-12/move')).toHaveLength(0);
  }, 20_000);

  it('covers overspending from Ready to Assign, and opens a category’s transactions', async () => {
    let saved = budget('2026-12', [line('power', 'Power', { activity: -500, available: -500 })]);
    const api = mockApi({
      'GET /api/budget/2026-12': () => saved,
      'GET /api/accounts': [],
      'POST /api/budget/2026-12/move': ({ body }: { body: { fromCategoryId: string; toCategoryId: string; amount: number } }) => {
        saved = moveInBudget(saved as never, body) as never;
        return { ok: true };
      },
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: 'Move money for Power' }));
    await user.click(await screen.findByLabelText('Take it from', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Ready to Assign (£10.00)' }));
    await user.click(screen.getByRole('button', { name: 'Move' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/budget/2026-12/move')[0]?.body).toEqual({
        fromCategoryId: 'income',
        toCategoryId: 'power',
        amount: 500,
      }),
    );
    await waitFor(() => expect(within(screen.getByTestId('category-Power')).getByTestId('available')).toHaveTextContent('£0.00'));
    expect(screen.getByRole('link', { name: 'Activity in Power' })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = Power and month = 2026-12')}`,
    );
  }, 20_000);
});

const groups = [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }];
const categories = [{ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null }];
const tx = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  accountId: 'acc-1',
  date: '2026-12-02',
  amount: -120000,
  payee: id,
  memo: '',
  note: '',
  tags: [],
  categoryId: null,
  transferAccountId: null,
  source: 'manual',
  recurringId: null,
  splits: [],
  ...extra,
});

describe('transactions', () => {
  it('warns what deleting a transaction also does', () => {
    const accounts = [account({ id: 'acc-2', name: 'Savings' })] as never;
    expect(deleteWarning(tx('', { transferAccountId: 'acc-2', source: 'bank' }) as never, accounts)).toBe(
      'Delete this transaction? Its other side in Savings goes too, or needs a category if it came from the bank. It won’t be imported again, so this account’s balance will no longer match the bank’s.',
    );
    expect(deleteWarning(tx('Shop') as never, undefined)).toBe('Delete Shop?');
  });

  it('edits a transaction’s date, payee, amount and memo', async () => {
    let saved = [
      tx('Landlord'),
      tx('Split shop', {
        categoryId: 'split',
        amount: -1000,
        splits: [
          { categoryId: 'rent', amount: -500, payee: '', transferAccountId: null },
          { categoryId: 'rent', amount: -500, payee: '', transferAccountId: null },
        ],
      }),
      tx('ATM', { categoryId: 'transfer', transferAccountId: 'acc-2', amount: -2000 }),
      tx('Wages', { amount: 5000, date: '2026-12-01' }),
    ];
    const api = mockApi({
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Cash' })],
      'GET /api/categories': { groups, categories },
      'GET /api/transactions': () => page(saved),
      'PATCH /api/transactions/Landlord': ({ body }: { body: Record<string, unknown> }) => {
        saved = saved.map((row) => (row.id === 'Landlord' ? { ...row, ...body } : row));
        return saved[0];
      },
      'PATCH /api/transactions/Wages': () => saved[3],
      'PATCH /api/transactions/ATM': () => saved[2],
    });
    const { user } = renderApp('/transactions');
    const edit = async (name: string) => {
      await user.click(await screen.findByRole('button', { name: `More for ${name}` }));
      await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
      return screen.findByRole('form', { name: 'Edit transaction' });
    };

    // A split's amount can't change; a transfer's other side follows.
    let form = await edit('Split shop');
    expect(within(form).getByLabelText('Amount')).toBeDisabled();
    expect(within(form).getByText(/Undo the split to change the amount/)).toBeInTheDocument();
    await closeDialog(user);
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Edit transaction' })).not.toBeInTheDocument());
    form = await edit('ATM');
    expect(within(form).getByText(/its other side in Cash changes to match/)).toBeInTheDocument();
    await closeDialog(user);
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Edit transaction' })).not.toBeInTheDocument());

    form = await edit('Landlord');
    const amount = within(form).getByLabelText('Amount');
    await user.clear(amount);
    await user.type(amount, 'lots');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter an amount, like 12.50')).toBeInTheDocument();
    expect(api.sent('PATCH', '/api/transactions/Landlord')).toHaveLength(0);

    await user.clear(amount);
    await user.type(amount, '1250');
    await user.click(within(form).getByRole('radio', { name: 'Inflow' }).closest('label')!);
    const date = within(form).getByLabelText(/^Date/);
    await user.clear(date);
    await user.type(date, '2026-12-03');
    await user.clear(within(form).getByLabelText('Payee'));
    await user.type(within(form).getByLabelText('Payee'), ' Refund ');
    await user.type(within(form).getByLabelText('Memo'), ' Deposit back ');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api.sent('PATCH', '/api/transactions/Landlord')[0]?.body).toEqual({
        date: '2026-12-03',
        payee: 'Refund',
        memo: 'Deposit back',
        note: '',
        tags: [],
        amount: 125000,
      }),
    );
    expect(await screen.findByTestId('transaction-Refund')).toBeInTheDocument();

    // Money in stays money in, and money out stays money out, when the amount isn't changed.
    await edit('Wages');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.sent('PATCH', '/api/transactions/Wages')[0]?.body).toMatchObject({ amount: 5000 }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Edit transaction' })).not.toBeInTheDocument());
    await edit('ATM');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.sent('PATCH', '/api/transactions/ATM')[0]?.body).toMatchObject({ amount: -2000 }));
  }, 30_000);

  it('edits a transaction before the accounts load', async () => {
    mockApi({
      'GET /api/accounts': { status: 500, body: { error: 'Down' } },
      'GET /api/categories': { groups, categories },
      'GET /api/transactions': page([tx('Landlord')]),
    });
    const { user } = renderApp('/transactions');
    await user.click(await screen.findByRole('button', { name: 'More for Landlord' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(await screen.findByRole('form', { name: 'Edit transaction' })).toBeInTheDocument();
  });
});

describe('accounts', () => {
  it('edits an account', async () => {
    const api = mockApi({
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
      'GET /api/bank/status': { enabled: false, providers: [] },
      'PATCH /api/accounts/acc-1': ({ body }: { body: Record<string, unknown> }) => account(body),
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'More for Current' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit account' }));
    let dialog = await screen.findByRole('dialog');
    let name = within(dialog).getByLabelText(/Account name/);
    await user.clear(name);
    await user.type(name, '   ');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(api.sent('PATCH', '/api/accounts/acc-1')).toHaveLength(0);
    await closeDialog(user);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'More for Current' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit account' }));
    dialog = await screen.findByRole('dialog');
    name = within(dialog).getByLabelText(/Account name/);

    await user.clear(name);
    await user.type(name, 'Joint');
    await choose(user, dialog, 'Type', 'Savings');
    await user.click(within(dialog).getByLabelText(/Include in budget/));
    await user.click(within(dialog).getByLabelText(/Closed/));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api.sent('PATCH', '/api/accounts/acc-1')[0]?.body).toEqual({ name: 'Joint', type: 'savings', onBudget: false, closed: true }),
    );
  });

  it('shows when the bank’s balance differs, and matches it', async () => {
    let saved = [account({ balance: 10000, bankBalance: 12500 }), account({ id: 'acc-2', name: 'Savings' })];
    const api = mockApi({
      'GET /api/accounts': () => saved,
      'GET /api/bank/status': { enabled: false, providers: [] },
      'POST /api/accounts/acc-1/reconcile': () => {
        saved = [account({ balance: 12500, bankBalance: 12500 }), saved[1]!];
        return saved[0];
      },
    });
    const { user } = renderApp('/accounts');
    const check = await screen.findByTestId('balance-check');
    expect(check).toHaveTextContent('Bank says £125.00');
    await user.click(within(check).getByRole('button', { name: 'Match bank' }));
    await waitFor(() => expect(api.sent('POST', '/api/accounts/acc-1/reconcile')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId('balance-check')).not.toBeInTheDocument());
  });

  it('asks for a credit card’s balance as a negative amount', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/bank/status': { enabled: false, providers: [] } });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'Add account' }));
    const dialog = await screen.findByRole('dialog');
    await choose(user, dialog, 'Type', 'Credit card');
    expect(within(dialog).getByText(/as a negative amount/)).toBeInTheDocument();
  });
});

describe('deleting categories', () => {
  it('moves the money and transactions to the chosen category', async () => {
    const both = [
      { id: 'g1', name: 'Bills', sortOrder: 1, potId: null },
      { id: 'g2', name: 'Fun', sortOrder: 2, potId: null },
    ];
    const cats = [
      { id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null },
      { id: 'games', groupId: 'g2', name: 'Games', sortOrder: 1, hidden: false, potId: null },
      { id: 'films', groupId: 'g2', name: 'Films', sortOrder: 2, hidden: false, potId: null },
    ];
    const api = mockApi({
      'GET /api/categories': { groups: both, categories: cats },
      'GET /api/accounts': [],
      'GET /api/pots': { status: 500, body: { error: 'No pots' } },
      'DELETE /api/categories/games': { ok: true },
      'DELETE /api/groups/g2': { ok: true },
    });
    const { user } = renderApp('/categories');
    await user.click(await screen.findByRole('button', { name: 'Delete Games' }));
    await user.click(await screen.findByLabelText('Move its transactions and money to', { selector: 'input' }));
    // Not to itself.
    expect(screen.queryByRole('option', { name: 'Games' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'Films' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.sent('DELETE', '/api/categories/games')[0]?.query.get('moveTo')).toBe('films'));

    await user.click(screen.getByRole('button', { name: 'Delete Fun' }));
    await user.click(await screen.findByLabelText('Move its transactions and money to', { selector: 'input' }));
    // Not to a category in the group going.
    expect(screen.queryByRole('option', { name: 'Films' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'Rent' }));
    // Changing your mind and picking again.
    await clearSelect(user, screen.getByLabelText('Move its transactions and money to', { selector: 'input' }));
    await choose(user, document.body, 'Move its transactions and money to', 'Rent');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.sent('DELETE', '/api/groups/g2')[0]?.query.get('moveTo')).toBe('rent'));
  });
});

describe('notes and tags', () => {
  it('adds a note and tags, shows them, and filters by tag', async () => {
    let saved = [tx('Cafe', { note: 'With Sam\nPaid back', tags: ['work'] }), tx('Train')];
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [{ tag: 'work', count: 1 }],
      'GET /api/transactions': ({ query }: { query: URLSearchParams }) =>
        page(
          saved.filter((row) => {
            const tag = query.get('tag') ?? /^tag = (\w+)$/.exec(query.get('q') ?? '')?.[1];
            return !tag || (row.tags as string[]).includes(tag);
          }),
        ),
      'PATCH /api/transactions/Train': ({ body }: { body: Record<string, unknown> }) => {
        saved = saved.map((row) => (row.id === 'Train' ? { ...row, ...body } : row)) as typeof saved;
        return saved[1];
      },
    });
    const { user } = renderApp('/transactions');
    const cafe = await screen.findByTestId('transaction-Cafe');
    expect(within(cafe).getByTestId('note')).toHaveTextContent('With Sam Paid back');

    await user.click(await screen.findByRole('button', { name: 'More for Train' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const form = await screen.findByRole('form', { name: 'Edit transaction' });
    await user.type(within(form).getByLabelText('Note'), ' Client visit ');
    const tags = within(form).getByLabelText('Tags', { selector: 'input' });
    await user.type(tags, 'wo');
    await user.click(await screen.findByRole('option', { name: 'work' }));
    await user.type(tags, '#Travel,TRAVEL,');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api.sent('PATCH', '/api/transactions/Train')[0]?.body).toMatchObject({ note: 'Client visit', tags: ['work', 'travel'] }),
    );

    // Pressing a tag searches for it.
    const train = await screen.findByTestId('transaction-Train');
    await user.click(await within(train).findByRole('button', { name: 'Show transactions tagged travel' }));
    expect(await screen.findByRole('combobox', { name: 'Search transactions' })).toHaveValue('tag = travel');
    await waitFor(() => expect(screen.queryByTestId('transaction-Cafe')).not.toBeInTheDocument());
    expect(api.sent('GET', '/api/transactions').at(-1)?.query.get('q')).toBe('tag = travel');
    await user.clear(screen.getByRole('combobox', { name: 'Search transactions' }));
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('transaction-Cafe')).toBeInTheDocument();

    // Or pick one from the Tag filter.
    await choose(user, document.body, 'Tag', 'work (1)');
    await waitFor(() => expect(api.sent('GET', '/api/transactions').at(-1)?.query.get('tag')).toBe('work'));
    await user.click(await screen.findByRole('button', { name: 'Show all tags' }));
    await waitFor(() => expect(screen.queryByText(/Showing transactions tagged/)).not.toBeInTheDocument());
  }, 30_000);

  it('says when there are no tags yet, and keeps the tag shown in the filter', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [],
      'GET /api/transactions': page([]),
    });
    renderApp('/transactions?accountId=acc-1&tag=work');
    // The tag being shown stays in the filter, even with no tags to pick.
    await waitFor(() => expect(screen.getByLabelText('Tag', { selector: 'input' }).closest('.ant-select')).toHaveTextContent('work'));
  });
});
