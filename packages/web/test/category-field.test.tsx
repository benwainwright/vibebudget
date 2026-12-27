import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { onPhone, page, renderApp } from './support/harness.tsx';
import { setup, transactions } from './support/transactions-page.tsx';

const split = {
  ...transactions[1]!,
  id: 't3',
  payee: 'Supermarket',
  categoryId: 'split',
  splits: [{ categoryId: 'rent', amount: 250_000, payee: '', transferAccountId: null }],
};

describe('a transaction’s category on a phone', () => {
  it('opens the list of categories, transfers and all', async () => {
    onPhone();
    const api = setup({
      'PATCH /api/transactions/t1': {
        ...transactions[0],
        categoryId: 'transfer',
        transferAccountId: 'acc-2',
      },
    });
    const { user } = renderApp('/transactions');
    await user.click(
      await screen.findByRole('button', { name: 'Category for Landlord: Choose category' }),
    );
    const sheet = await screen.findByRole('dialog', { name: 'Category for Landlord' });
    await user.type(within(sheet).getByLabelText('Search categories'), 'savings');
    await user.click(await within(sheet).findByRole('option', { name: 'Transfer: Savings' }));
    await waitFor(() => {
      expect(api.bodies('PATCH', '/api/transactions/t1')).toEqual([
        { categoryId: 'transfer', transferAccountId: 'acc-2' },
      ]);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('opens the split of a split transaction', async () => {
    onPhone();
    setup({ 'GET /api/transactions': page([split]) });
    const { user } = renderApp('/transactions');
    await user.click(
      await screen.findByRole('button', { name: 'Category for Supermarket: Split: Rent' }),
    );
    expect(await screen.findByRole('form', { name: 'Split' })).toBeInTheDocument();
  });
});

describe('the space around a transaction’s category', () => {
  it('doesn’t tick the row, unlike the rest of it', async () => {
    setup();
    const { user } = renderApp('/transactions');
    const landlord = await screen.findByTestId('transaction-Landlord');
    const ticked = within(landlord).getByRole('checkbox', { name: 'Choose Landlord' });
    await user.click(landlord.querySelector('[data-category-cell]')!);
    expect(ticked).not.toBeChecked();
    await user.click(within(landlord).getByText('-£1,200.00'));
    expect(ticked).toBeChecked();
  });
});
