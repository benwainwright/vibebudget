import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { categoryOptions } from '../src/components/CategorySelect.tsx';
import { account, findOption, mockApi, onPhone, page, renderApp, type ApiRequest } from './harness.tsx';

const groups = [
  { id: 'g1', name: 'Bills', sortOrder: 1, potId: null },
  { id: 'g2', name: 'Empty', sortOrder: 2, potId: null },
];
const categories = [
  { id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null },
  { id: 'old', groupId: 'g1', name: 'Old', sortOrder: 2, hidden: true, potId: null },
];
const transactions = [
  {
    id: 't1',
    accountId: 'acc-1',
    date: '2026-12-02',
    amount: -120000,
    payee: 'Landlord',
    memo: 'RENT',
    note: '',
    tags: [],
    categoryId: null,
    source: 'bank',
  },
  {
    id: 't2',
    accountId: 'acc-1',
    date: '2026-12-01',
    amount: 250000,
    payee: 'Employer',
    memo: '',
    note: '',
    tags: [],
    categoryId: 'income',
    source: 'bank',
  },
];

function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
    'GET /api/categories': { groups, categories },
    'GET /api/transactions': page(transactions),
    ...extra,
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('categoryOptions', () => {
  it('offers transfers to the accounts given', () => {
    expect(categoryOptions(groups, categories, [account({ id: 'cash', name: 'Cash' }) as never]).slice(0, 2)).toEqual([
      { label: 'Income', title: 'Income', options: [{ value: 'income', label: 'Ready to Assign' }] },
      { label: 'Transfer to or from', title: 'Transfer to or from', options: [{ value: 'transfer:cash', label: 'Transfer: Cash' }] },
    ]);
    expect(categoryOptions(groups, categories, [])[1]).toEqual({
      label: 'Bills',
      title: 'Bills',
      options: [
        { value: 'rent', label: 'Rent' },
        { value: 'old', label: 'Old' },
      ],
    });
  });

  it('offers Ready to Assign and every category by group, hidden ones too, and no transfer without an account', () => {
    expect(categoryOptions(groups, categories)).toEqual([
      { label: 'Income', title: 'Income', options: [{ value: 'income', label: 'Ready to Assign' }] },
      {
        label: 'Bills',
        title: 'Bills',
        options: [
          { value: 'rent', label: 'Rent' },
          { value: 'old', label: 'Old' },
        ],
      },
    ]);
  });
});

describe('a transaction’s payee', () => {
  const payees = [
    { name: 'Landlord Lettings', count: 9, lastDate: '2026-12-02', renamedFrom: 0, tags: [] },
    { name: 'Landlord', count: 1, lastDate: '2026-12-02', renamedFrom: 0, tags: [] },
    { name: 'Employer', count: 1, lastDate: '2026-12-01', renamedFrom: 0, tags: [] },
  ];
  const nameless = { ...transactions[0], id: 't3', payee: '', memo: 'NO NAME' };
  const coffee = {
    importId: 'p1',
    accountId: 'acc-1',
    date: '2026-12-03',
    amount: -350,
    payee: 'Coffee Cart',
    categoryId: null,
    transferAccountId: null,
  };
  const start = () =>
    setup({
      'GET /api/transactions': page([...transactions, nameless]),
      'GET /api/pending': [coffee],
      'GET /api/payees': payees,
    });
  const search = () => screen.getByRole('combobox', { name: 'Search transactions' });

  it('is what pressing its name shows only the transactions of', async () => {
    const api = start();
    const { user } = renderApp('/transactions?accountId=acc-1');
    await user.click(await screen.findByRole('button', { name: 'Show only Landlord' }));
    await waitFor(() => {
      expect(search()).toHaveValue('payee = Landlord');
    });
    await waitFor(() => {
      const query = api.sent('GET', '/api/transactions').at(-1)?.query;
      expect(query?.get('q')).toBe('payee = Landlord');
      // Still in the account shown.
      expect(query?.get('accountId')).toBe('acc-1');
    });
    // Again changes nothing.
    await user.click(await screen.findByRole('button', { name: 'Show only Landlord' }));
    expect(search()).toHaveValue('payee = Landlord');
    await user.click(await screen.findByRole('button', { name: 'Show only Employer' }));
    await waitFor(() => {
      expect(search()).toHaveValue('payee = Employer');
    });
  });

  it('is what pressing a pending payment shows too, quoted if it needs it', async () => {
    start();
    const { user } = renderApp('/transactions?accountId=acc-1');
    const pending = await screen.findByTestId('pending-Coffee Cart');
    // Not on the Payees page until it settles.
    expect(within(pending).queryByRole('link', { name: 'Open Coffee Cart in Payees' })).toBeNull();
    await user.click(within(pending).getByText('Pending'));
    await waitFor(() => {
      expect(search()).toHaveValue('payee = "Coffee Cart"');
    });
  });

  it('leaves a pending payment’s balance as the account’s after it, whatever rows are listed', async () => {
    setup({
      'GET /api/accounts': [account({ balance: 50000 })],
      // The newest that matches a search isn't the account's newest.
      'GET /api/transactions': page([{ ...transactions[0], balance: 12300 }]),
      'GET /api/pending': [coffee],
      'GET /api/payees': payees,
    });
    renderApp('/transactions?accountId=acc-1&q=amount > 1');
    const pending = await screen.findByTestId('pending-Coffee Cart');
    await waitFor(() => {
      expect(pending).toHaveTextContent('£496.50');
    });
  });

  it('is ticked by pressing its row, but not by pressing the row’s controls or selecting text', async () => {
    start();
    const { user } = renderApp('/transactions?accountId=acc-1');
    const landlord = await screen.findByTestId('transaction-Landlord');
    const box = within(landlord).getByRole('checkbox', { name: 'Choose Landlord' });
    await user.click(within(landlord).getByText('-£1,200.00'));
    expect(box).toBeChecked();
    await user.click(landlord.querySelector('.c-pick') as Element);
    expect(box).not.toBeChecked();
    // Its own box changes it just the once.
    await user.click(box);
    expect(box).toBeChecked();
    await user.click(within(landlord).getByLabelText('Category for Landlord'));
    await user.keyboard('{Escape}');
    // Its menu opens outside the row, but React passes on its presses.
    await user.click(within(landlord).getByRole('button', { name: 'More for Landlord' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    const memo = within(landlord).getByText('RENT');
    await user.pointer([
      { keys: '[MouseLeft>]', target: memo, offset: 0 },
      { target: memo, offset: 4 },
      { keys: '[/MouseLeft]', target: memo, offset: 4 },
    ]);
    expect(String(window.getSelection())).toBe('RENT');
    expect(box).toBeChecked();
    expect(search()).toHaveValue('');
  });

  it('opens on the Payees page, above others like it, ready for a tag', async () => {
    start();
    const { user } = renderApp('/transactions?accountId=acc-1');
    await user.click(await screen.findByRole('link', { name: 'Open Landlord in Payees' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Tags for Landlord')).toHaveFocus();
    });
    expect(screen.getByLabelText('Search payees')).toHaveValue('Landlord');
    expect(screen.getAllByTestId(/^payee-/).map((row) => row.dataset.testid)).toEqual(['payee-Landlord', 'payee-Landlord Lettings']);
    // Searching again, it coming back leaves you typing.
    await user.clear(screen.getByLabelText('Search payees'));
    await user.type(screen.getByLabelText('Search payees'), 'emp');
    expect(screen.queryByTestId('payee-Landlord')).toBeNull();
    await user.clear(screen.getByLabelText('Search payees'));
    expect(await screen.findByTestId('payee-Landlord')).toBeInTheDocument();
    expect(screen.getByLabelText('Search payees')).toHaveFocus();
  });
});

describe('TransactionsPage', () => {
  it('lists transactions with their account, memo and category', async () => {
    setup();
    renderApp('/transactions?accountId=all');
    const landlord = await screen.findByTestId('transaction-Landlord');
    expect(within(landlord).getByText('RENT')).toBeInTheDocument();
    expect(within(landlord).getByText('-£1,200.00')).toBeInTheDocument();
    expect(within(landlord).getByText('2 Dec 2026')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(landlord).getByText('Current')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
    await waitFor(() => {
      expect(within(screen.getByTestId('transaction-Employer')).getByLabelText('Category for Employer', { selector: 'input' })).toHaveValue(
        'Ready to Assign',
      );
    });
  });

  it('categorises a transaction', async () => {
    const api = setup({ 'PATCH /api/transactions/t1': { ...transactions[0], categoryId: 'rent' } });
    const { user } = renderApp('/transactions');
    const landlord = await screen.findByTestId('transaction-Landlord');
    await user.click(within(landlord).getByLabelText('Category for Landlord', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Rent' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({ categoryId: 'rent', transferAccountId: null });
    });
  });

  it('offers no transfers until the accounts load', async () => {
    setup({ 'GET /api/accounts': { status: 500, body: { error: 'Broken' } } });
    const { user } = renderApp('/transactions');
    const landlord = await screen.findByTestId('transaction-Landlord');
    await user.click(within(landlord).getByLabelText('Category for Landlord', { selector: 'input' }));
    await screen.findByRole('option', { name: 'Rent' });
    expect(screen.queryByRole('option', { name: /^Transfer/ })).not.toBeInTheDocument();
  });

  it('makes a transaction a transfer to another account', async () => {
    let saved = transactions;
    const api = setup({
      'GET /api/transactions': () => page(saved),
      'PATCH /api/transactions/t1': () => {
        saved = [{ ...transactions[0]!, categoryId: 'transfer', transferAccountId: 'acc-2' } as never, transactions[1]!];
        return saved[0];
      },
    });
    const { user } = renderApp('/transactions');
    const landlord = await screen.findByTestId('transaction-Landlord');
    await user.click(within(landlord).getByLabelText('Category for Landlord', { selector: 'input' }));
    // Only other accounts are offered.
    expect(screen.queryByRole('option', { name: 'Transfer: Current' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'Transfer: Savings' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({ categoryId: 'transfer', transferAccountId: 'acc-2' });
    });
    await waitFor(() => {
      expect(within(landlord).getByLabelText('Category for Landlord')).toHaveValue('Transfer: Savings');
    });
  });

  it('reports a failed update and deletes transactions', async () => {
    const api = setup({
      'PATCH /api/transactions/t1': { status: 404, body: { error: 'Category not found' } },
      'DELETE /api/transactions/t2': { ok: true },
      'DELETE /api/transactions/t1': { status: 500, body: { error: 'Could not delete' } },
    });
    const { user } = renderApp('/transactions');
    const landlord = await screen.findByTestId('transaction-Landlord');
    await user.click(within(landlord).getByLabelText('Category for Landlord', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Rent' }));
    expect(await screen.findByText('Category not found')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete Employer' }));

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(api.sent('DELETE', '/api/transactions/t2')).toHaveLength(1);
    });
    await user.click(screen.getByRole('button', { name: 'Delete Landlord' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Could not delete')).toBeInTheDocument();
  });

  it('loads a long history a page at a time', async () => {
    const shop = (n: number) => ({ ...transactions[0], id: `m${String(n)}`, payee: `Shop ${String(n)}` });
    const api = setup({
      'GET /api/transactions': (request: ApiRequest) =>
        request.query.get('cursor') === 'page-2' ? page([shop(2)]) : page([shop(0), shop(1)], 'page-2'),
    });
    const { user } = renderApp('/transactions');
    expect(await screen.findByTestId('transaction-Shop 1')).toBeInTheDocument();
    expect(screen.queryByTestId('transaction-Shop 2')).not.toBeInTheDocument();
    expect(api.sent('GET', '/api/transactions')[0]?.query.get('limit')).toBe('100');
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByTestId('transaction-Shop 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('marks transactions with their schedules', async () => {
    const linked = [
      { ...transactions[0], recurringId: 's1' },
      { ...transactions[1], recurringId: 'gone' },
    ];
    setup({
      'GET /api/transactions': page(linked),
      'GET /api/recurring': [{ id: 's1', name: 'Rent' }],
    });
    renderApp('/transactions?accountId=all');
    expect(
      within(await screen.findByTestId('transaction-Landlord')).getByText('Rent', { selector: '.ant-tag, .ant-tag span' }),
    ).toBeInTheDocument();
    expect(within(screen.getByTestId('transaction-Employer')).getByText('Recurring')).toBeInTheDocument();
  });

  it('suggests payees already in use', async () => {
    setup({
      'GET /api/payees': [
        { name: 'Landlord', count: 3, lastDate: '2026-12-02', renamedFrom: 0 },
        { name: 'Tesco', count: 2, lastDate: '2026-12-01', renamedFrom: 0 },
      ],
    });
    const { user } = renderApp('/add');
    await user.type(await screen.findByLabelText('Paid to'), 'lord');
    expect(await findOption('Landlord')).toBeInTheDocument();
    expect(screen.queryByTitle('Tesco')).not.toBeInTheDocument();
  });

  it('takes a category off a transaction', async () => {
    const api = setup({ 'PATCH /api/transactions/t2': { ...transactions[1], categoryId: null } });
    const { user } = renderApp('/transactions');
    await user.click(await screen.findByLabelText('Category for Employer'));
    await user.click(await findOption('Uncategorised'));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t2')[0]?.body).toEqual({ categoryId: null, transferAccountId: null });
    });
  });

  it('draws a long list a screenful at a time, and more only when asked', async () => {
    const many = Array.from({ length: 30 }, (_, index) => ({
      ...transactions[0],
      id: `t${String(index)}`,
      payee: `Shop ${String(index)}`,
    }));
    const api = setup({ 'GET /api/transactions': page(many) });
    const { user } = renderApp('/transactions?accountId=all');
    expect(await screen.findByTestId('transaction-Shop 24')).toBeInTheDocument();
    // It doesn't keep growing by itself.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByTestId('transaction-Shop 25')).not.toBeInTheDocument();
    const requests = api.sent('GET', '/api/transactions').length;
    // Rows already loaded come first, without asking the server.
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByTestId('transaction-Shop 29')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(api.sent('GET', '/api/transactions')).toHaveLength(requests);
  });

  it('shows one account’s or every account’s, with nothing but the search to narrow them', async () => {
    const api = setup({ 'GET /api/tags': [{ tag: 'holiday', count: 1 }] });
    const { unmount } = renderApp('/transactions?accountId=acc-1');
    expect(await screen.findByRole('heading', { name: 'Current' })).toBeInTheDocument();
    expect(await screen.findByTestId('transaction-Landlord')).toBeInTheDocument();
    expect(api.sent('GET', '/api/transactions').some((request) => request.query.get('accountId') === 'acc-1')).toBe(true);
    expect(screen.queryByLabelText('Account', { selector: 'input' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Tag', { selector: 'input' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Only uncategorised' })).not.toBeInTheDocument();
    unmount();
    renderApp('/transactions?accountId=all');
    expect(await screen.findByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
    // Other lists load alongside, so any request for the list, not only the last.
    await waitFor(() => {
      expect(api.sent('GET', '/api/transactions').some((request) => !request.query.has('accountId'))).toBe(true);
    });
  });

  it('opens on the first account in the sidebar, unless something else narrows it', async () => {
    const api = setup({
      'GET /api/accounts': [
        account({ id: 'old', name: 'Old', hidden: true }),
        account({ id: 'acc-2', name: 'Savings' }),
        account({ id: 'acc-1', name: 'Current' }),
      ],
    });
    const { unmount } = renderApp('/transactions');
    expect(await screen.findByRole('heading', { name: 'Savings' })).toBeInTheDocument();
    expect(api.requests.some((request) => request.path === '/api/transactions' && !request.query.has('accountId'))).toBe(false);
    unmount();
    renderApp('/transactions?q=category%20%3D%20none');
    expect(await screen.findByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
  });

  it('shows an empty list and load errors', async () => {
    setup({ 'GET /api/transactions': page([]) });
    renderApp('/transactions');
    expect(await screen.findByText('No transactions.')).toBeInTheDocument();
  });

  it('shows errors loading transactions', async () => {
    setup({ 'GET /api/transactions': { status: 500, body: { error: 'Boom' } } });
    renderApp('/transactions');
    expect(await screen.findByText('Boom')).toBeInTheDocument();
  });

  it('adds transactions in a panel over the list, starting in the account shown', async () => {
    setup();
    const { user } = renderApp('/transactions?accountId=acc-2');
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Add a transaction' }));
    expect((await panel.findByLabelText('Account', { selector: 'input' })).closest('.ant-select')).toHaveTextContent('Savings');
  });

  it('leaves adding to the round button on a phone, which starts in the account shown too', async () => {
    onPhone();
    setup();
    const { user } = renderApp('/transactions?accountId=acc-2');
    expect(await screen.findByRole('heading', { name: 'Savings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add transaction' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Add a transaction' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Add a transaction' }));
    expect((await panel.findByLabelText('Account', { selector: 'input' })).closest('.ant-select')).toHaveTextContent('Savings');
  });

  it('opens the add panel with no account chosen when showing every account', async () => {
    setup();
    const { user } = renderApp('/transactions?q=category%20%3D%20none');
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByRole('heading', { name: 'Add a transaction' })).toBeInTheDocument();
  });

  it('works before categories and accounts load', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { status: 500, body: { error: 'x' } },
      'GET /api/transactions': page(transactions),
    });
    renderApp('/transactions');
    expect(await screen.findByTestId('transaction-Landlord')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add transaction' })).not.toBeInTheDocument();
  });
});
