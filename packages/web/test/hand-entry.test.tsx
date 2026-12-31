import { toIsoDate } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { findDefaultAccount } from '#src/pages/AddTransactionPage/default-account.ts';
import { choose, closeDialog, mockApi, renderApp, pressOnceReady } from './support/harness.tsx';
import { bankAccount, cash, tx, base, phone, submitButton } from './support/hand-entry.tsx';

afterEach(() => vi.unstubAllGlobals());

describe('adding a transaction by hand', () => {
  it('picks the first open account the bank sends transactions for', () => {
    expect(findDefaultAccount([cash, bankAccount] as never)?.id).toBe('bank');
    expect(findDefaultAccount([cash] as never)?.id).toBe('cash');
    expect(findDefaultAccount([])).toBeUndefined();
  });

  it('opens from the round button on a phone, and from the home page on a laptop', async () => {
    phone();
    base();
    const { user, unmount } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Add transaction' }));
    expect(await screen.findByRole('heading', { name: 'Add transaction' })).toBeInTheDocument();
    unmount();
    vi.unstubAllGlobals();
    base();
    renderApp('/');
    await pressOnceReady(user, 'Add transaction');
    expect(await screen.findByRole('heading', { name: 'Add transaction' })).toBeInTheDocument();
  });

  it('says what’s missing, then adds it, with a category found by searching that shows what’s left', async () => {
    phone();
    const api = base({ 'POST /api/transactions/by-hand': tx('Pret', { id: 'new' }) });
    const { user } = renderApp('/add');
    await user.click(await submitButton());
    expect(screen.getByText('Enter an amount, like 12.50')).toBeInTheDocument();
    expect(screen.getByText('Who was it paid to?')).toBeInTheDocument();
    expect(screen.getByText('Choose a category')).toBeInTheDocument();
    expect(api.sent('POST', '/api/transactions/by-hand')).toHaveLength(0);

    await user.type(screen.getByLabelText('Amount'), '12.50');
    await user.type(screen.getByLabelText('Payee'), 'Pret');
    await user.click(screen.getByRole('button', { name: 'Category' }));
    const list = await screen.findByRole('listbox', { name: 'Categories' });
    expect(within(list).getByRole('option', { name: /Groceries/ })).toHaveTextContent('Groceries£300.00');
    expect(within(list).getByRole('option', { name: /Old/ })).toBeInTheDocument();
    expect(within(list).getByRole('option', { name: 'Ready to Assign' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search categories'), 'zzz');
    expect(screen.getByText('No categories match “zzz”.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search categories'));
    await user.type(screen.getByLabelText('Search categories'), 'bill');
    expect(within(list).getByRole('option', { name: /Rent/ })).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search categories'));
    await user.type(screen.getByLabelText('Search categories'), 'eat');
    await user.click(within(list).getByRole('option', { name: /Eating out/ }));
    expect(screen.getByRole('button', { name: 'Category' })).toHaveTextContent('Eating out · -£5.00 left');

    await user.type(screen.getByLabelText('Note'), ' Lunch ');
    await user.click(await submitButton());
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/by-hand')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/transactions/by-hand')[0]?.body).toEqual({
      accountId: 'bank',
      tags: [],
      date: toIsoDate(new Date()),
      amount: -1250,
      payee: 'Pret',
      note: 'Lunch',
      categoryId: 'eat',
      transferAccountId: null,
      splits: [],
    });
    expect(await screen.findByText('Added. It waits on the home page until the bank’s transaction pairs with it.')).toBeInTheDocument();
  });

  it('asks for a date when it’s been cleared on a phone', async () => {
    phone();
    const api = base({ 'POST /api/transactions/by-hand': () => new Promise(() => undefined) });
    const { user } = renderApp('/add');
    await user.type(await screen.findByLabelText('Amount'), '12.50');
    await user.type(screen.getByLabelText('Payee'), 'Pret');
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: /Groceries/ }));
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '' } });
    await user.click(await submitButton());
    expect(await screen.findByText('Choose a date')).toBeInTheDocument();
    expect(api.sent('POST', '/api/transactions/by-hand')).toHaveLength(0);
  });

  it('adds money in, to another account and date, and says when it paired at once or didn’t need to', async () => {
    const replies = [tx('Pay', { awaitingBank: false, source: 'bank' }), tx('Gift', { awaitingBank: false })];
    const api = base({ 'POST /api/transactions/by-hand': () => replies.shift() });
    const { user, unmount } = renderApp('/add');
    await user.click(await screen.findByText('Paid in'));
    await user.type(screen.getByLabelText('Amount'), '2000');
    await user.type(screen.getByLabelText('Payee'), 'Work');
    await choose({ user, container: document.body, label: 'Category', option: 'Ready to Assign' });
    const date = screen.getByLabelText('Date');
    fireEvent.change(date, { target: { value: '' } });
    fireEvent.change(date, { target: { value: '2026-12-01' } });
    await user.click(await submitButton());
    expect(await screen.findByText('Added, and paired with the bank’s transaction')).toBeInTheDocument();
    expect(api.sent('POST', '/api/transactions/by-hand')[0]?.body).toMatchObject({
      amount: 200_000,
      categoryId: 'income',
      date: '2026-12-01',
    });

    unmount();
    renderApp('/add');
    await user.type(await screen.findByLabelText('Amount'), '5');
    await user.type(screen.getByLabelText('Payee'), 'Gran');
    await choose({ user, container: document.body, label: 'Category', option: 'Fun money' });
    await user.click(screen.getByLabelText('Account'));
    await user.click(await screen.findByTitle('Cash'));
    await user.click(await submitButton());
    expect(await screen.findByText('Added')).toBeInTheDocument();
    expect(api.sent('POST', '/api/transactions/by-hand')[1]?.body).toMatchObject({ accountId: 'cash', amount: -500 });
  });

  it('splits between categories and payees, with the last part taking what’s left', async () => {
    const api = base({ 'POST /api/transactions/by-hand': tx('Tesco') });
    const { user } = renderApp('/add');
    await user.type(await screen.findByLabelText('Amount'), '30');
    await user.type(screen.getByLabelText('Payee'), 'Tesco');
    await choose({ user, container: document.body, label: 'Category', option: 'Groceries' });
    await user.click(screen.getByRole('button', { name: 'Split it' }));
    expect(screen.getByTestId('part-2')).toHaveTextContent('Groceries');
    expect(screen.getByLabelText('Amount 2')).toHaveValue('30.00');
    expect(screen.getByLabelText('Amount 2')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add part' }));
    await user.click(screen.getByRole('button', { name: 'Delete part 2' }));
    await user.click(await submitButton());
    expect(screen.getByText('Choose a category')).toBeInTheDocument();
    expect(screen.getByText('Enter an amount, like 12.50')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Amount 1'), '35');
    expect(screen.getByText('The other parts leave nothing for this one')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Amount 1'));
    await user.type(screen.getByLabelText('Amount 1'), '10');
    expect(screen.getByLabelText('Amount 2')).toHaveValue('20.00');
    await choose({ user, container: document.body, label: 'Category 1', option: 'Fun money' });
    await user.type(screen.getByLabelText('Payee 1'), 'Toy shop');
    await user.click(await submitButton());
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/by-hand')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/transactions/by-hand')[0]?.body).toMatchObject({
      amount: -3000,
      categoryId: null,
      splits: [
        { categoryId: 'fun', amount: -1000, payee: 'Toy shop' },
        { categoryId: 'food', amount: -2000, payee: '' },
      ],
    });
  });

  it('goes back to one category when a split is down to one part, and starts a split empty without an amount', async () => {
    base();
    const { user } = renderApp('/add');
    await user.click(await screen.findByRole('button', { name: 'Split it' }));
    expect(screen.getByLabelText('Amount 1')).toHaveValue('');
    expect(screen.getByLabelText('Amount 2')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Delete part 1' }));
    expect(screen.getByLabelText('Category', { selector: 'input' })).toBeInTheDocument();
  });

  it('offers transfers from an account the bank doesn’t send, which need no payee', async () => {
    const api = base({ 'POST /api/transactions/by-hand': tx('Transfer', { awaitingBank: false }) });
    const { user } = renderApp('/add?account=cash');
    await user.type(await screen.findByLabelText('Amount'), '30');
    await choose({ user, container: document.body, label: 'Category', option: 'Transfer: Monzo' });
    expect(screen.queryByLabelText('Payee')).not.toBeInTheDocument();
    await user.click(await submitButton());
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/by-hand')[0]?.body).toMatchObject({ payee: 'Transfer', transferAccountId: 'bank' });
    });
  });

  it('forgets a transfer when the account changes to one the bank sends', async () => {
    base();
    const { user } = renderApp('/add?account=cash');
    await screen.findByLabelText('Amount');
    await choose({ user, container: document.body, label: 'Category', option: 'Transfer: Monzo' });
    await user.click(screen.getByRole('button', { name: 'Split it' }));
    expect(screen.getByTestId('part-2')).toHaveTextContent('Transfer: Monzo');
    await user.click(screen.getByLabelText('Account'));
    await user.click(await screen.findByTitle('Monzo'));
    expect(screen.getByTestId('part-2')).not.toHaveTextContent('Transfer: Monzo');
  });

  it('stays on the form when adding fails, and copes without categories or a budget', async () => {
    phone();
    mockApi({
      'GET /api/accounts': [bankAccount],
      'GET /api/payees': [],
      'POST /api/transactions/by-hand': { status: 500, body: { error: 'Database is down' } },
    });
    const { user } = renderApp('/add');
    await user.click(await screen.findByRole('button', { name: 'Category' }));
    expect(await screen.findByRole('option', { name: 'Ready to Assign' })).toBeInTheDocument();
    await closeDialog(user);
    await user.click(screen.getByText('Paid in'));
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: 'Ready to Assign' }));
    await user.type(screen.getByLabelText('Amount'), '1');
    await user.type(screen.getByLabelText('Payee'), 'Shop');
    await user.click(await submitButton());
    expect(await screen.findByText('Database is down')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add transaction' })).toBeInTheDocument();
  });

  it('asks for an account when there is none to put it in', async () => {
    base({ 'GET /api/accounts': [] });
    const { user } = renderApp('/add');
    await user.click(await submitButton());
    expect(screen.getByText('Choose an account')).toBeInTheDocument();
  });
});
