import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { queryFor, ruleFrom, scheduleFrom } from '#src/lib/from-transaction.ts';
import {
  account,
  choose,
  mockApi,
  openMenu,
  page,
  placeholderOf,
  renderApp,
} from './support/harness.tsx';

const groups = [{ id: 'g1', name: 'Spending', sortOrder: 1, potId: null }];
const categories = ['Groceries', 'Household', 'Fun'].map((name, index) => ({
  id: name.toLowerCase(),
  groupId: 'g1',
  name,
  sortOrder: index,
  hidden: false,
  potId: null,
}));
const tx = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  accountId: 'acc-1',
  date: '2026-12-02',
  amount: -10_000,
  payee: id,
  memo: '',
  note: '',
  tags: [],
  categoryId: null,
  source: 'bank',
  recurringId: null,
  splits: [],
  ...extra,
});

function setup(transactions: unknown[], extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account()],
    'GET /api/categories': { groups, categories },
    'GET /api/transactions': page(transactions),
    ...extra,
  });
}

const payee = (name: string) => ({
  name,
  count: 1,
  lastDate: '2026-12-02',
  renamedFrom: 0,
  tags: [],
});

describe('making things from a transaction', () => {
  it('suggests a query, a rule and a schedule like the transaction', () => {
    const shop = tx('LONDIS', { amount: -2599, categoryId: 'groceries' });
    expect(queryFor(shop as never)).toBe(
      'payee ~~ LONDIS and direction = out and amount >= 23.39 and amount <= 28.59',
    );
    expect(ruleFrom(tx('', { amount: 500, categoryId: 'split' }) as never)).toEqual({
      name: 'New rule',
      query: 'direction = in and amount >= 4.50 and amount <= 5.50',
      categoryId: null,
    });
    expect(ruleFrom(shop as never)).toEqual({
      name: 'LONDIS',
      query: 'payee = LONDIS',
      categoryId: 'groceries',
    });
    expect(
      scheduleFrom(tx('ACME', { amount: 300_000, categoryId: 'income' }) as never),
    ).toMatchObject({
      name: 'ACME',
      frequency: 'monthly',
      amount: 300_000,
      anchorDate: '2026-12-02',
      isSalary: true,
    });
    expect(
      scheduleFrom(
        tx('Savings', {
          amount: -500,
          categoryId: 'transfer',
          transferAccountId: 'acc-2',
        }) as never,
      ).categoryId,
    ).toBeNull();
    expect(scheduleFrom(tx('', { amount: -5 }) as never)).toMatchObject({
      name: 'New scheduled payment',
      isSalary: false,
    });
  });

  it('creates a rule from a transaction', async () => {
    const api = setup([tx('LONDIS', { amount: -2599, categoryId: 'groceries' })], {
      'POST /api/rules': { status: 201, body: {} },
    });
    const { user } = renderApp('/transactions');
    await openMenu(user, 'LONDIS');
    await user.click(await screen.findByRole('menuitem', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    expect(within(form).getByLabelText('Name')).toHaveValue('LONDIS');
    await user.click(within(form).getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/rules')[0]?.body).toMatchObject({
        name: 'LONDIS',
        categoryId: 'groceries',
      });
    });
  }, 20_000);

  it('schedules a transaction', async () => {
    const api = setup([tx('ACME', { amount: 300_000, categoryId: 'income' })], {
      'POST /api/recurring': { status: 201, body: {} },
    });
    const { user } = renderApp('/transactions');
    await openMenu(user, 'ACME');
    await user.click(await screen.findByRole('menuitem', { name: 'Add scheduled payment' }));
    const form = await screen.findByRole('form', { name: 'Scheduled payment' });
    expect(within(form).getByLabelText('Amount')).toHaveValue('3000.00');
    expect(within(form).getByLabelText(/This is my salary/)).toBeChecked();
    await user.click(within(form).getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/recurring')[0]?.body).toMatchObject({
        amount: 300_000,
        anchorDate: '2026-12-02',
        isSalary: true,
        frequency: 'monthly',
      });
    });
  });
});

describe('split transactions', () => {
  it('splits a transaction from its category picker, and edits or undoes the split', async () => {
    let saved: Record<string, unknown> = tx('Supermarket', { categoryId: 'groceries' });
    const api = setup([], {
      'GET /api/transactions': () => page([saved, tx('Other')]),
      'PUT /api/transactions/Supermarket/splits': ({
        body,
      }: {
        body: { splits: { categoryId: string; amount: number }[] };
      }) => {
        saved = {
          ...saved,
          categoryId: body.splits.length > 0 ? 'split' : null,
          splits: body.splits,
        };
        return saved;
      },
    });
    const { user } = renderApp('/transactions');
    await user.click(await screen.findByRole('button', { name: /^Category for Supermarket:/ }));
    await user.click(await screen.findByRole('option', { name: 'Split across categories…' }));
    const form = await screen.findByRole('form', { name: 'Split' });
    expect(within(form).getByLabelText('Amount 2')).toHaveValue('100.00');
    expect(within(form).queryByRole('button', { name: 'Delete part 1' })).not.toBeInTheDocument();

    await user.type(within(form).getByLabelText('Amount 1'), 'x');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(within(form).getByText('Choose a category')).toBeInTheDocument();
    expect(within(form).getByText('Enter an amount, like 12.50')).toBeInTheDocument();
    await user.clear(within(form).getByLabelText('Amount 1'));
    await user.type(within(form).getByLabelText('Amount 1'), '30');
    await choose({
      user,
      container: within(form).getByTestId('part-1'),
      label: 'Category 1',
      option: 'Household',
    });
    await user.click(within(form).getByRole('button', { name: 'Add part' }));
    await user.type(within(form).getByLabelText('Amount 2'), '10');
    expect(within(form).getByLabelText('Amount 3')).toHaveValue('60.00');
    await choose({
      user,
      container: within(form).getByTestId('part-2'),
      label: 'Category 2',
      option: 'Fun',
    });
    expect(placeholderOf(within(form).getByLabelText('Payee 1'))).toBe('Supermarket');
    await user.type(within(form).getByLabelText('Payee 2'), ' Cinema ');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PUT', '/api/transactions/Supermarket/splits')[0]?.body).toEqual({
        splits: [
          { categoryId: 'household', amount: -3000, payee: '', transferAccountId: null },
          { categoryId: 'fun', amount: -1000, payee: 'Cinema', transferAccountId: null },
          { categoryId: 'groceries', amount: -6000, payee: '', transferAccountId: null },
        ],
      });
    });
    const field = await screen.findByText('Split: Household, Fun (Cinema), Groceries');

    await user.click(field);
    const again = await screen.findByRole('form', { name: 'Split' });
    expect(within(again).getByLabelText('Amount 2')).toHaveValue('10.00');
    expect(within(again).getByLabelText('Payee 2')).toHaveValue('Cinema');
    await user.click(within(again).getByRole('button', { name: 'Delete part 2' }));
    expect(within(again).getByLabelText('Amount 2')).toHaveValue('70.00');
    await user.click(within(again).getByRole('button', { name: 'Undo split' }));
    await waitFor(() => {
      expect(api.sent('PUT', '/api/transactions/Supermarket/splits')[1]?.body).toEqual({
        splits: [],
      });
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Category for Supermarket: Choose category' }),
      ).toBeInTheDocument();
    });
  }, 30_000);

  it('asks for no payee on a part that is a transfer', async () => {
    const api = setup([tx('Shop', { categoryId: 'groceries' })], {
      'GET /api/accounts': [account(), account({ id: 'cash', name: 'Cash' })],
      'PUT /api/transactions/Shop/splits': { ok: true },
    });
    const { user } = renderApp('/transactions?accountId=all');
    await user.click(await screen.findByRole('button', { name: /^Category for Shop:/ }));
    await user.click(await screen.findByRole('option', { name: 'Split across categories…' }));
    const form = await screen.findByRole('form', { name: 'Split' });
    await user.type(within(form).getByLabelText('Payee 1'), 'Typed first');
    await choose({
      user,
      container: within(form).getByTestId('part-1'),
      label: 'Category 1',
      option: 'Transfer: Cash',
    });
    expect(within(form).queryByLabelText('Payee 1')).not.toBeInTheDocument();
    await user.type(within(form).getByLabelText('Amount 1'), '20');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PUT', '/api/transactions/Shop/splits')[0]?.body).toEqual({
        splits: [
          { categoryId: 'transfer', amount: -2000, payee: '', transferAccountId: 'cash' },
          { categoryId: 'groceries', amount: -8000, payee: '', transferAccountId: null },
        ],
      });
    });
  });

  it('starts splitting a transfer with no category, since a part can’t be a transfer', async () => {
    setup([tx('ATM', { categoryId: 'transfer', transferAccountId: 'cash' })]);
    const { user } = renderApp('/transactions');
    await openMenu(user, 'ATM');
    await user.click(await screen.findByRole('menuitem', { name: 'Split across categories' }));
    const form = await screen.findByRole('form', { name: 'Split' });
    expect(within(form).getByLabelText('Category 1', { selector: 'input' })).toHaveValue('');
  });

  it('splits an income from the menu, and closes without saving', async () => {
    setup([tx('Refund', { amount: 2000 })]);
    const { user } = renderApp('/transactions');
    await openMenu(user, 'Refund');
    await user.click(await screen.findByRole('menuitem', { name: 'Split across categories' }));
    const form = await screen.findByRole('form', { name: 'Split' });
    await user.click(within(form).getByRole('button', { name: 'Add part' }));
    expect(within(form).getByLabelText('Amount 2')).toHaveValue('');
    expect(within(form).getByLabelText('Amount 3')).toHaveValue('20.00');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Split' })).not.toBeInTheDocument();
    });
  });
});

describe('scheduled payment form', () => {
  it('saves a one-off payment, and checks its date and amount', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/recurring': [],
      'POST /api/recurring': { status: 201, body: {} },
    });
    const { user } = renderApp('/settings/scheduled');
    await user.click(await screen.findByRole('button', { name: 'Add scheduled payment' }));
    const form = await screen.findByRole('form', { name: 'Scheduled payment' });
    await user.type(within(form).getByLabelText('Name'), 'Car tax');
    await user.type(within(form).getByRole('combobox', { name: 'Query' }), 'payee ~ dvla');
    await choose({ user, container: form, label: 'How often', option: 'One-off' });
    await user.click(within(form).getByRole('button', { name: 'Add' }));
    expect(
      await screen.findByText('Choose a date, or the budget and forecast will leave it out'),
    ).toBeInTheDocument();
    await user.type(within(form).getByLabelText('Date'), '2027-03-01');
    await user.type(within(form).getByLabelText('Amount'), 'lots');
    await user.click(within(form).getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Enter an amount, like 12.50')).toBeInTheDocument();
    await user.clear(within(form).getByLabelText('Amount'));
    await user.type(within(form).getByLabelText('Amount'), '190');
    await user.click(within(form).getByRole('radio', { name: 'Paid in' }).closest('label')!);
    await user.click(within(form).getByLabelText(/This is my salary/));
    await user.click(within(form).getByRole('radio', { name: 'Paid out' }).closest('label')!);
    expect(within(form).queryByLabelText(/This is my salary/)).not.toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/recurring')[0]?.body).toMatchObject({
        frequency: 'once',
        anchorDate: '2027-03-01',
        amount: -19_000,
        isSalary: false,
      });
    });
  }, 30_000);

  it('shows salary and amounts in the list', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/recurring': [
        {
          id: 's1',
          name: 'Pay',
          frequency: 'monthly',
          categoryId: null,
          query: 'payee ~ x',
          sortOrder: 1,
          amount: 300_000,
          anchorDate: '2026-12-28',
          isSalary: true,
          matched: 0,
          lastDate: null,
          lastAmount: null,
          nextDue: '2026-12-28',
        },
      ],
    });
    renderApp('/recurring');
    const row = await screen.findByTestId('recurring-Pay');
    expect(within(row).getByText('Salary')).toBeInTheDocument();
    expect(within(row).getByText('£3,000.00')).toBeInTheDocument();
  });
});

const transfer = ({
  id,
  originalPayee,
  transferAccountId,
}: {
  id: string;
  originalPayee: string;
  transferAccountId: string;
}) => tx(id, { payee: 'Transfer', originalPayee, categoryId: 'transfer', transferAccountId });

const payeeCell = (row: HTMLElement) => row.querySelector('.cPayee');

describe('transfers', () => {
  const accounts = [
    account(),
    account({ id: 'acc-2', name: 'Holiday' }),
    account({ id: 'old', name: 'Earlier moves', closed: true }),
  ];

  it('makes rules and schedules by the name a transfer came with', () => {
    const atm = transfer({ id: 't1', originalPayee: 'ATM', transferAccountId: 'acc-2' }) as never;
    expect(ruleFrom(atm)).toEqual({
      name: 'ATM',
      query: 'payee = ATM',
      categoryId: 'transfer:acc-2',
    });
    expect(scheduleFrom(atm)).toMatchObject({
      name: 'ATM',
      query: expect.stringContaining('payee ~~ ATM') as unknown,
    });
  });

  it('shows the one payee, where the money went, and what it came as unless that says no more', async () => {
    setup(
      [
        transfer({ id: 't1', originalPayee: 'ATM', transferAccountId: 'acc-2' }),
        transfer({ id: 't2', originalPayee: 'Holiday', transferAccountId: 'acc-2' }),
        transfer({ id: 't3', originalPayee: 'Bills Pot', transferAccountId: 'old' }),
      ],
      {
        'GET /api/accounts': accounts,
      },
    );
    const { user } = renderApp('/transactions?accountId=all');
    await user.click(await screen.findByRole('button', { name: /^3 transfers on/ }));
    const rows = await screen.findAllByTestId('transaction-Transfer');
    expect(
      rows.map((row) =>
        within(row)
          .getByRole('button', { name: /^Category for/ })
          .getAttribute('aria-label'),
      ),
    ).toEqual([
      'Category for Transfer: Transfer: Holiday',
      'Category for Transfer: Transfer: Holiday',
      'Category for Transfer: Transfer: Earlier moves',
    ]);
    expect(payeeCell(rows[0]!)).toHaveTextContent('TransferATM');
    expect(payeeCell(rows[1]!)?.textContent).toBe('Transfer');
    expect(payeeCell(rows[2]!)).toHaveTextContent('TransferBills Pot');
  });

  it('can’t have their payee edited, though the rest can be', async () => {
    const api = setup([transfer({ id: 't1', originalPayee: 'ATM', transferAccountId: 'acc-2' })], {
      'GET /api/accounts': accounts,
      'PATCH /api/transactions/t1': {},
    });
    const { user } = renderApp('/transactions');
    await openMenu(user, 'Transfer');
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const form = await screen.findByRole('form', { name: 'Edit transaction' });
    expect(within(form).getByLabelText('Payee')).toHaveValue('Transfer');
    expect(within(form).getByLabelText('Payee')).toBeDisabled();
    await user.type(within(form).getByLabelText('Memo'), 'Market');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toMatchObject({ memo: 'Market' });
    });
    expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).not.toHaveProperty('payee');
  });

  it('can’t be chosen to merge on the Payees page', async () => {
    setup([], {
      'GET /api/payees': [payee('Transfer'), payee('Tesco')],
      'GET /api/payees/similar': [],
    });
    renderApp('/settings/payees');
    expect(await screen.findByTestId('payee-Transfer')).toBeInTheDocument();
    expect(screen.getByLabelText('Choose Tesco')).toBeInTheDocument();
    expect(screen.queryByLabelText('Choose Transfer')).not.toBeInTheDocument();
  });
});
