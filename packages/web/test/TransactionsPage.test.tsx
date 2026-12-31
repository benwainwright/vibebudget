import { formatDate } from '#src/lib/format.ts';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { account, findOption, mockApi, onPhone, openMenu, page, renderApp, type ApiRequest } from './support/harness.tsx';
import { transactions, setup } from './support/transactions-page.tsx';

const shop = (shopNumber: number) => ({ ...transactions[0], id: `m${String(shopNumber)}`, payee: `Shop ${String(shopNumber)}` });

afterEach(() => vi.unstubAllGlobals());

describe('TransactionsPage', () => {
  it('lists transactions with their account, memo and category', async () => {
    setup();
    renderApp('/transactions?accountId=all');
    const landlord = await screen.findByTestId('transaction-Landlord');
    expect(within(landlord).getByText('RENT')).toBeInTheDocument();
    expect(within(landlord).getByText('-£1,200.00')).toBeInTheDocument();
    expect(within(landlord).getByText(formatDate('2026-12-02'))).toBeInTheDocument();
    await waitFor(() => {
      expect(within(landlord).getByText('Current')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
    await waitFor(() => {
      expect(
        within(screen.getByTestId('transaction-Employer')).getByRole('button', { name: 'Category for Employer: Ready to Assign' }),
      ).toBeInTheDocument();
    });
  });

  it('categorises a transaction', async () => {
    const api = setup({ 'PATCH /api/transactions/t1': { ...transactions[0], categoryId: 'rent' } });
    const { user } = renderApp('/transactions');
    const landlord = await screen.findByTestId('transaction-Landlord');
    await user.click(within(landlord).getByRole('button', { name: /^Category for Landlord:/ }));
    await user.click(await screen.findByRole('option', { name: 'Rent' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({ categoryId: 'rent', transferAccountId: null });
    });
  });

  it('offers no transfers until the accounts load', async () => {
    setup({ 'GET /api/accounts': { status: 500, body: { error: 'Broken' } } });
    const { user } = renderApp('/transactions');
    const landlord = await screen.findByTestId('transaction-Landlord');
    await user.click(within(landlord).getByRole('button', { name: /^Category for Landlord:/ }));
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
    await user.click(within(landlord).getByRole('button', { name: /^Category for Landlord:/ }));
    expect(screen.queryByRole('option', { name: 'Transfer: Current' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'Transfer: Savings' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({ categoryId: 'transfer', transferAccountId: 'acc-2' });
    });
    await waitFor(() => {
      expect(within(landlord).getByRole('button', { name: 'Category for Landlord: Transfer: Savings' })).toBeInTheDocument();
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
    await user.click(within(landlord).getByRole('button', { name: /^Category for Landlord:/ }));
    await user.click(await screen.findByRole('option', { name: 'Rent' }));
    expect(await screen.findByText('Category not found')).toBeInTheDocument();

    await openMenu(user, 'Employer');
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(api.sent('DELETE', '/api/transactions/t2')).toHaveLength(1);
    });
    await openMenu(user, 'Landlord');
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Could not delete')).toBeInTheDocument();
  });

  it('loads a long history a page at a time', async () => {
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

  it('says below the list when the next page couldn’t be loaded, and loads it on another try', async () => {
    let isDown = true;
    const nextPage = () => (isDown ? { status: 500, body: { error: 'Down' } } : page([shop(2)]));
    setup({
      'GET /api/transactions': (request: ApiRequest) =>
        request.query.get('cursor') === 'page-2' ? nextPage() : page([shop(0), shop(1)], 'page-2'),
    });
    const { user } = renderApp('/transactions');
    await user.click(await screen.findByRole('button', { name: 'Load more' }));
    const problem = await screen.findByText('Couldn’t load any more');
    const lastRow = screen.getByTestId('transaction-Shop 1');
    expect(lastRow.compareDocumentPosition(problem)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    isDown = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await user.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByTestId('transaction-Shop 2')).toBeInTheDocument();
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
    expect(within(screen.getByTestId('transaction-Employer')).getByText('Scheduled payment')).toBeInTheDocument();
  });

  it('suggests payees already in use', async () => {
    setup({
      'GET /api/payees': [
        { name: 'Landlord', count: 3, lastDate: '2026-12-02', renamedFrom: 0 },
        { name: 'Tesco', count: 2, lastDate: '2026-12-01', renamedFrom: 0 },
      ],
    });
    const { user } = renderApp('/add');
    await user.type(await screen.findByLabelText('Payee'), 'lord');
    expect(await findOption('Landlord')).toBeInTheDocument();
    expect(screen.queryByTitle('Tesco')).not.toBeInTheDocument();
  });

  it('takes a category off a transaction', async () => {
    const api = setup({ 'PATCH /api/transactions/t2': { ...transactions[1], categoryId: null } });
    const { user } = renderApp('/transactions');
    await user.click(await screen.findByRole('button', { name: /^Category for Employer:/ }));
    await user.click(await findOption('Uncategorised'));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t2')[0]?.body).toEqual({ categoryId: null, transferAccountId: null });
    });
  });

  it('draws a long list a screenful at a time, and more only when asked', async () => {
    const many = Array.from({ length: 30 }, (_item, index) => ({
      ...transactions[0],
      id: `t${String(index)}`,
      payee: `Shop ${String(index)}`,
    }));
    const api = setup({ 'GET /api/transactions': page(many) });
    const { user } = renderApp('/transactions?accountId=all');
    expect(await screen.findByTestId('transaction-Shop 24')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByTestId('transaction-Shop 25')).not.toBeInTheDocument();
    const requests = api.sent('GET', '/api/transactions').length;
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
    expect(await screen.findByText('Transactions show here once your bank sends them or you add them yourself.')).toBeInTheDocument();
  });

  it('clears a search that found nothing', async () => {
    setup({ 'GET /api/transactions': page([]) });
    const { user } = renderApp('/transactions?q=nowhere');
    await user.click(await screen.findByRole('button', { name: 'Clear the search' }));
    expect(await screen.findByText('Transactions show here once your bank sends them or you add them yourself.')).toBeInTheDocument();
  });

  it('shows errors loading transactions', async () => {
    setup({ 'GET /api/transactions': { status: 500, body: { error: 'Boom' } } });
    renderApp('/transactions');
    expect(await screen.findByText('Couldn’t load your transactions')).toBeInTheDocument();
  });

  it('adds transactions in a panel over the list, starting in the account shown', async () => {
    setup();
    const { user } = renderApp('/transactions?accountId=acc-2');
    const button = await screen.findByRole('button', { name: 'Add transaction' });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    await user.click(button);
    const panel = within(await screen.findByRole('dialog', { name: 'Add transaction' }));
    const chosen = await panel.findByLabelText('Account', { selector: 'input' });
    expect(chosen.closest('.ant-select')).toHaveTextContent('Savings');
  });

  it('leaves adding to the round button on a phone, which starts in the account shown too', async () => {
    onPhone();
    setup();
    const { user } = renderApp('/transactions?accountId=acc-2');
    expect(await screen.findByRole('heading', { name: 'Savings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add transaction' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Add transaction' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Add transaction' }));
    const chosen = await panel.findByLabelText('Account', { selector: 'input' });
    expect(chosen.closest('.ant-select')).toHaveTextContent('Savings');
  });

  it('opens the add panel with no account chosen when showing every account', async () => {
    setup();
    const { user } = renderApp('/transactions?q=category%20%3D%20none');
    const button = await screen.findByRole('button', { name: 'Add transaction' });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    await user.click(button);
    expect(await screen.findByRole('heading', { name: 'Add transaction' })).toBeInTheDocument();
  });

  it('works before categories and accounts load', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { status: 500, body: { error: 'x' } },
      'GET /api/transactions': page(transactions),
    });
    renderApp('/transactions');
    expect(await screen.findByTestId('transaction-Landlord')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add transaction' })).toBeDisabled();
  });
});
