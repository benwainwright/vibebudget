import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { categoryOptions } from '../src/components/CategorySelect/category-options.tsx';
import { account, page, renderApp } from './harness.tsx';
import { groups, categories, transactions, setup } from './TransactionsPageFixtures.tsx';

const search = () => screen.getByRole('combobox', { name: 'Search transactions' });

afterEach(() => vi.unstubAllGlobals());

describe('categoryOptions', () => {
  it('offers transfers to the accounts given', () => {
    expect(categoryOptions({ groups, categories, transferAccounts: [account({ id: 'cash', name: 'Cash' }) as never] }).slice(0, 2)).toEqual(
      [
        { label: 'Income', title: 'Income', options: [{ value: 'income', label: 'Ready to Assign' }] },
        { label: 'Transfer to or from', title: 'Transfer to or from', options: [{ value: 'transfer:cash', label: 'Transfer: Cash' }] },
      ],
    );
    expect(categoryOptions({ groups, categories, transferAccounts: [] })[1]).toEqual({
      label: 'Bills',
      title: 'Bills',
      options: [
        { value: 'rent', label: 'Rent' },
        { value: 'old', label: 'Old' },
      ],
    });
  });

  it('offers Ready to Assign and every category by group, hidden ones too, and no transfer without an account', () => {
    expect(categoryOptions({ groups, categories })).toEqual([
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
    await user.click(landlord.querySelector('.c-pick') as Element);
    expect(box).not.toBeChecked();
    await user.click(box);
    expect(box).toBeChecked();
    await user.click(within(landlord).getByLabelText('Category for Landlord'));
    await user.keyboard('{Escape}');
    await user.click(within(landlord).getByRole('button', { name: 'More for Landlord' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    const memo = within(landlord).getByText('RENT');
    await user.pointer([
      { keys: '[MouseLeft>]', target: memo, offset: 0 },
      { target: memo, offset: 4 },
      { keys: '[/MouseLeft]', target: memo, offset: 4 },
    ]);
    expect(String(globalThis.getSelection())).toBe('RENT');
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
    expect(screen.getAllByTestId(/^payee-/).map((row) => row.dataset['testid'])).toEqual(['payee-Landlord', 'payee-Landlord Lettings']);
    await user.clear(screen.getByLabelText('Search payees'));
    await user.type(screen.getByLabelText('Search payees'), 'emp');
    expect(screen.queryByTestId('payee-Landlord')).toBeNull();
    await user.clear(screen.getByLabelText('Search payees'));
    expect(await screen.findByTestId('payee-Landlord')).toBeInTheDocument();
    expect(screen.getByLabelText('Search payees')).toHaveFocus();
  });
});
