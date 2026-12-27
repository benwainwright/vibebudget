import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { selectOptions } from '#src/components/domain/categories/CategorySelect/select-options.ts';
import { account, openMenu, page, renderApp } from './support/harness.tsx';
import { transactions, setup } from './support/transactions-page.tsx';

const search = () => screen.getByRole('combobox', { name: 'Search transactions' });

afterEach(() => vi.unstubAllGlobals());

describe('selectOptions', () => {
  it('puts choices in their groups, and those without one on their own', () => {
    const plain = { available: null, needs: 0 };
    const rent = { id: 'rent', name: 'Rent', group: 'Bills', available: 500, needs: 100 };
    expect(selectOptions([{ id: 'income', name: 'Ready to Assign', group: '', ...plain }, rent])).toEqual([
      { value: 'income', label: 'Ready to Assign', ...plain },
      { label: 'Bills', title: 'Bills', options: [{ value: 'rent', label: 'Rent', available: 500, needs: 100 }] },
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
  const start = (more = {}) =>
    setup({
      'GET /api/transactions': page([...transactions, nameless]),
      'GET /api/pending': [coffee],
      'GET /api/payees': payees,
      ...more,
    });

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
      expect(query?.get('accountId')).toBe('acc-1');
    });
    await user.click(await screen.findByRole('button', { name: 'Show only Landlord' }));
    expect(search()).toHaveValue('payee = Landlord');
    await user.click(await screen.findByRole('button', { name: 'Show only Employer' }));
    await waitFor(() => {
      expect(search()).toHaveValue('payee = Employer');
    });
  });

  it('has its payee’s tags beside it, settled or pending, which show every transaction with that tag', async () => {
    setup({
      'GET /api/transactions': page(transactions),
      'GET /api/pending': [coffee],
      'GET /api/payees': [
        { name: 'Landlord', count: 1, lastDate: '2026-12-02', renamedFrom: 0, tags: ['home'] },
        { name: 'Coffee Cart', count: 1, lastDate: '2026-12-02', renamedFrom: 0, tags: ['treats'] },
      ],
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    const coffeeRow = await screen.findByTestId('pending-Coffee Cart');
    expect(within(coffeeRow).getByRole('button', { name: 'Show transactions with a payee tagged treats' })).toHaveTextContent('treats');
    await user.click(screen.getByRole('button', { name: 'Show transactions with a payee tagged home' }));
    await waitFor(() => {
      expect(search()).toHaveValue('payee.tag = home');
    });
  });

  it('can be tagged from its row’s menu, settled or pending, without leaving the list', async () => {
    const api = start({
      'GET /api/payees': [...payees, { name: 'Coffee Cart', count: 1, lastDate: '2026-12-02', renamedFrom: 0, tags: ['treats'] }],
      'PUT /api/payees/tags': { payee: 'Landlord', tags: ['home'] },
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    await openMenu(user, 'Landlord');
    await user.click(await screen.findByRole('menuitem', { name: 'Tag Landlord' }));
    const panel = await screen.findByRole('dialog', { name: 'Tag Landlord' });
    await user.type(within(panel).getByLabelText('Tags for Landlord', { selector: 'input' }), 'home,');
    await waitFor(() => {
      expect(api.bodies('PUT', '/api/payees/tags')).toEqual([{ payee: 'Landlord', tags: ['home'] }]);
    });
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    fireEvent.contextMenu(await screen.findByTestId('pending-Coffee Cart'));
    await user.click(await screen.findByRole('menuitem', { name: 'Tag Coffee Cart' }));
    expect(await screen.findByRole('dialog', { name: 'Tag Coffee Cart' })).toHaveTextContent('treats');
  });

  it('can’t be tagged from a transfer’s menu, as every transfer has the same one', async () => {
    const transfer = { ...transactions[0], id: 't4', payee: 'Transfer', categoryId: 'transfer', transferAccountId: 'acc-2' };
    start({
      'GET /api/transactions': page([transfer]),
      'GET /api/payees': [{ name: 'Transfer', count: 1, lastDate: '2026-12-02', renamedFrom: 0, tags: [] }],
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    await openMenu(user, 'Transfer');
    expect(await screen.findByRole('menuitem', { name: 'Open Transfer in Payees' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Tag Transfer' })).toBeNull();
  });

  it('is what pressing a pending payment shows too, quoted if it needs it', async () => {
    start();
    const { user } = renderApp('/transactions?accountId=acc-1');
    const pending = await screen.findByTestId('pending-Coffee Cart');
    expect(within(pending).queryByRole('link', { name: 'Open Coffee Cart in Payees' })).toBeNull();
    await user.click(within(pending).getByText('Pending'));
    await waitFor(() => {
      expect(search()).toHaveValue('payee = "Coffee Cart"');
    });
  });

  it('leaves a pending payment’s balance as the account’s after it, whatever rows are listed', async () => {
    setup({
      'GET /api/accounts': [account({ balance: 50_000 })],
      'GET /api/transactions': page([{ ...transactions[0], balance: 12_300 }]),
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
    await user.click(landlord.querySelector('.cPick') as Element);
    expect(box).not.toBeChecked();
    await user.click(box);
    expect(box).toBeChecked();
    await user.click(within(landlord).getByRole('button', { name: /^Category for Landlord:/ }));
    await user.keyboard('{Escape}');
    await openMenu(user, 'Landlord');
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    const memo = within(landlord).getByText('RENT');
    await user.pointer([
      { keys: '[MouseLeft>]', target: memo, offset: 0 },
      { target: memo, offset: 4 },
      { keys: '[/MouseLeft]', target: memo, offset: 4 },
    ]);
    expect(String(getSelection())).toBe('RENT');
    expect(box).toBeChecked();
    expect(search()).toHaveValue('');
  });

  it('opens on the Payees page, above others like it, ready for a tag', async () => {
    start();
    const { user } = renderApp('/transactions?accountId=acc-1');
    await openMenu(user, 'Landlord');
    await user.click(await screen.findByRole('menuitem', { name: 'Open Landlord in Payees' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Tags for Landlord')).toHaveFocus();
    });
    expect(screen.getByLabelText('Search payees')).toHaveValue('Landlord');
    expect(screen.getAllByTestId(/^payee-/).map((row) => row.dataset['testid'])).toEqual(['payee-Landlord', 'payee-Landlord Lettings']);
    await user.clear(screen.getByLabelText('Search payees'));
    await user.type(screen.getByLabelText('Search payees'), 'emp');
    expect(screen.queryByTestId('payee-Landlord')).toBeNull();
    await user.clear(screen.getByLabelText('Search payees'));
    expect(await screen.findByTestId('payee-Landlord')).toBeInTheDocument();
    expect(screen.getByLabelText('Search payees')).toHaveFocus();
  });
});
