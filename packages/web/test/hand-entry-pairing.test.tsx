import { formatDate } from '#src/lib/format.ts';
import { SPLIT_CATEGORY_ID } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { choose, closeDialog, mockApi, renderApp } from './support/harness.tsx';
import { tx, base, phone, submitButton } from './support/hand-entry.tsx';

const pending = ({
  payee,
  amount,
  accountId = 'bank',
}: {
  payee: string;
  amount: number;
  accountId?: string;
}) => ({
  accountId,
  importId: `p-${payee}`,
  date: '2026-12-15',
  amount,
  payee,
  memo: '',
  categoryId: null,
  transferAccountId: null,
  chosen: false,
  recurringId: null,
});

afterEach(() => vi.unstubAllGlobals());

describe('transactions waiting for the bank', () => {
  const split = tx('Tesco', {
    id: 'split',
    amount: -3000,
    categoryId: SPLIT_CATEGORY_ID,
    splits: [
      { categoryId: 'food', amount: -2000, payee: '', transferAccountId: null },
      { categoryId: 'fun', amount: -1000, payee: 'Toy shop', transferAccountId: null },
    ],
  });
  const options = [
    tx('TESCO STORES', {
      id: 'b1',
      amount: -3200,
      source: 'bank',
      awaitingBank: false,
      accountId: 'gone',
    }),
    tx('TESCO', { id: 'b2', amount: -3000, source: 'bank', awaitingBank: false }),
  ];

  it('lists them on the home page, and pairs one with the bank’s transaction picked', async () => {
    const api = base({
      'GET /api/transactions/awaiting': [
        tx('Pret', { id: 'pret' }),
        split,
        tx('Pay', { id: 'pay', amount: 1000, categoryId: 'income' }),
        tx('Odd', { id: 'odd', categoryId: 'deleted' }),
      ],
      'GET /api/transactions/pret/pair-options': [
        tx('PRET', { id: 'b3', source: 'bank', awaitingBank: false }),
      ],
      'GET /api/transactions/split/pair-options': options,
      'POST /api/transactions/pret/pair': tx('Pret', { awaitingBank: false }),
      'POST /api/transactions/split/pair': tx('Tesco', { awaitingBank: false }),
    });
    const { user } = renderApp('/');
    const card = await screen.findByTestId('waiting-for-bank');
    expect(within(card).getByTestId('waiting-Tesco')).toHaveTextContent(
      `Split · ${formatDate('2026-12-14')} · Monzo`,
    );
    expect(within(card).getByTestId('waiting-Pay')).toHaveTextContent('Ready to Assign');
    expect(within(card).getByTestId('waiting-Odd')).toHaveTextContent('Uncategorised');
    expect(within(card).getByTestId('waiting-Pret')).toHaveTextContent('Eating out');

    await user.click(within(card).getByTestId('waiting-Pret'));
    expect(await screen.findByText('Pair Pret')).toBeInTheDocument();
    await user.click(await screen.findByTestId('option-PRET'));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/pret/pair')[0]?.body).toEqual({
        bankTransactionId: 'b3',
      });
    });
    expect(await screen.findByText('Paired with the bank’s transaction')).toBeInTheDocument();

    await user.click(screen.getByTestId('waiting-Tesco'));
    expect(await screen.findByTestId('option-TESCO STORES')).toHaveTextContent(
      `${formatDate('2026-12-14')} ·`,
    );
    await user.click(screen.getByTestId('option-TESCO'));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/split/pair')[0]?.body).toEqual({
        bankTransactionId: 'b2',
      });
    });
  });

  it('changes a split’s parts to the bank’s amount before pairing', async () => {
    const api = base({
      'GET /api/transactions/awaiting': [split],
      'GET /api/transactions/split/pair-options': options,
      'POST /api/transactions/split/pair': tx('Tesco', { awaitingBank: false }),
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByTestId('waiting-Tesco'));
    await user.click(await screen.findByTestId('option-TESCO STORES'));
    expect(await screen.findByText('The bank says £32.00, not £30.00')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toHaveValue('32.00');
    expect(screen.getByLabelText('Amount')).toBeDisabled();
    expect(screen.getByLabelText('Payee')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Delete part 1' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Amount 2')).toHaveValue('12.00');
    await user.clear(screen.getByLabelText('Amount 1'));
    await user.type(screen.getByLabelText('Amount 1'), '22');
    await user.click(screen.getByRole('button', { name: 'Pair with the bank’s transaction' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/split/pair')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/transactions/split/pair')[0]?.body).toEqual({
      bankTransactionId: 'b1',
      splits: [
        { categoryId: 'food', amount: -2200, payee: '', transferAccountId: null },
        { categoryId: 'fun', amount: -1000, payee: 'Toy shop', transferAccountId: null },
      ],
    });
    expect(await screen.findByText('Paired with the bank’s transaction')).toBeInTheDocument();
  });

  it('pairs one with a payment the bank hasn’t settled yet, but not a split whose amount differs', async () => {
    const api = base({
      'GET /api/transactions/awaiting': [tx('Pret', { id: 'pret' }), split],
      'GET /api/transactions/pret/pair-options': [],
      'GET /api/transactions/pret/pending-options': [
        pending({ payee: 'PRET A MANGER', amount: -1250 }),
        pending({ payee: 'Other', amount: -1250, accountId: 'elsewhere' }),
      ],
      'GET /api/transactions/split/pair-options': [],
      'GET /api/transactions/split/pending-options': [pending({ payee: 'TESCO', amount: -3100 })],
      'POST /api/transactions/pret/pair-pending': tx('Pret', {
        pendingImportId: 'p-PRET A MANGER',
      }),
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByTestId('waiting-Pret'));
    const option = await screen.findByTestId('pending-option-PRET A MANGER');
    expect(option).toHaveTextContent('Pending');
    expect(option).toHaveTextContent(`${formatDate('2026-12-15')} · Monzo`);
    expect(
      screen.queryByText(/It pairs by itself when the bank’s arrives/),
    ).not.toBeInTheDocument();
    await user.click(option);
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/pret/pair-pending')[0]?.body).toEqual({
        accountId: 'bank',
        importId: 'p-PRET A MANGER',
      });
    });
    expect(
      await screen.findByText(
        'Paired with the pending payment. It counts once the payment settles.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByTestId('waiting-Tesco'));
    const tesco = await screen.findByTestId('pending-option-TESCO');
    expect(tesco).toBeDisabled();
    expect(tesco).toHaveTextContent('A different amount: pair the split once it settles');
  });

  it('says when it paired with a pending payment as it was added', async () => {
    base({ 'POST /api/transactions/by-hand': tx('Pret', { pendingImportId: 'p1' }) });
    const { user } = renderApp('/add?account=cash');
    const account = await screen.findByLabelText('Account', { selector: 'input' });
    expect(account.closest('.ant-select')).toHaveTextContent('Cash');
    await user.type(screen.getByLabelText('Amount'), '12.50');
    await user.type(screen.getByLabelText('Payee'), 'Pret');
    await choose({ user, container: document.body, label: 'Category', option: 'Fun money' });
    await user.click(await submitButton());
    expect(
      await screen.findByText(
        'Added, and paired with a payment the bank hasn’t settled yet. It counts once the payment settles.',
      ),
    ).toBeInTheDocument();
  });

  it('says when the split to change has gone, or there’s nothing to pair with yet', async () => {
    base({
      'GET /api/transactions/awaiting': [tx('Pret', { id: 'pret' })],
      'GET /api/transactions/pret/pair-options': [],
    });
    const { user, unmount } = renderApp('/add?pair=split&with=b1');
    expect(await screen.findByText(/That transaction has been paired already/)).toBeInTheDocument();
    unmount();
    renderApp('/');
    await user.click(await screen.findByTestId('waiting-Pret'));
    expect(
      await screen.findByText(/It pairs by itself when the bank’s arrives/),
    ).toBeInTheDocument();
  });

  it('can stop one waiting, or delete it', async () => {
    const api = base({
      'GET /api/transactions/awaiting': [tx('Cash', { id: 'c1' }), tx('Mistake', { id: 'm1' })],
      'GET /api/transactions/c1/pair-options': [],
      'GET /api/transactions/m1/pair-options': [],
      'POST /api/transactions/c1/keep': tx('Cash', { awaitingBank: false }),
      'DELETE /api/transactions/m1': { ok: true },
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByTestId('waiting-Cash'));
    await user.click(await screen.findByRole('button', { name: 'Not from the bank' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/c1/keep')).toHaveLength(1);
    });
    await user.click(screen.getByTestId('waiting-Mistake'));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const deletes = await screen.findAllByRole('button', { name: 'Delete' });
    await user.click(deletes.at(-1) as HTMLElement);
    await waitFor(() => {
      expect(api.sent('DELETE', '/api/transactions/m1')).toHaveLength(1);
    });
  });

  it('changes the parts of money coming in, and closes the lists without picking', async () => {
    phone();
    const income = tx('Refund', {
      id: 'in',
      amount: 3000,
      categoryId: SPLIT_CATEGORY_ID,
      splits: [
        { categoryId: 'food', amount: 2000, payee: '', transferAccountId: null },
        { categoryId: 'fun', amount: 1000, payee: '', transferAccountId: null },
      ],
    });
    const api = base({
      'GET /api/transactions/awaiting': [income],
      'GET /api/transactions/in/pair-options': [
        tx('REFUND', { id: 'b9', amount: 3100, source: 'bank', awaitingBank: false }),
      ],
      'POST /api/transactions/in/pair': income,
    });
    const { user, unmount } = renderApp('/add?pair=in&with=b9');
    expect(await screen.findByLabelText('Amount 2')).toHaveValue('11.00');
    await user.click(screen.getByRole('button', { name: 'Category 2' }));
    await screen.findByRole('listbox', { name: 'Categories' });
    await closeDialog(user);
    await user.click(screen.getByRole('button', { name: 'Pair with the bank’s transaction' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/in/pair')).toHaveLength(1);
    });
    expect(api.bodies('POST', '/api/transactions/in/pair')[0]).toMatchObject({
      splits: [{ amount: 2000 }, { amount: 1100 }],
    });
    unmount();
    renderApp('/');
    await user.click(await screen.findByTestId('waiting-Refund'));
    await user.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByTestId('option-REFUND')).not.toBeInTheDocument();
    });
  });

  it('lists them before the accounts and categories have loaded', async () => {
    mockApi({
      'GET /api/transactions/awaiting': [tx('Pret')],
      'GET /api/dashboard': {
        period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
        billsAtRisk: [],
        upcoming: [],
        toCategorise: [],
        recent: [],
        month: '2026-12',
      },
    });
    renderApp('/');
    expect(await screen.findByTestId('waiting-Pret')).toHaveTextContent(
      `Uncategorised · ${formatDate('2026-12-14')} ·`,
    );
  });

  it('shows the pairing list along the bottom on a phone', async () => {
    phone();
    base({
      'GET /api/transactions/awaiting': [tx('Pret', { id: 'pret' })],
      'GET /api/transactions/pret/pair-options': [],
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByTestId('waiting-Pret'));
    await waitFor(() => {
      expect(document.querySelector('.ant-drawer-bottom')).not.toBeNull();
    });
  });
});
