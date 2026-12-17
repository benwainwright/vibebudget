import { currentMonth, SPLIT_CATEGORY_ID, toIsoDate } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAccount } from '../src/pages/AddTransactionPage.tsx';
import { account, mockApi, renderApp } from './harness.tsx';

const groups = [
  { id: 'g1', name: 'Everyday', sortOrder: 1, potId: null },
  { id: 'g2', name: 'Bills', sortOrder: 2, potId: null },
];
const category = (id: string, groupId: string, name: string, sortOrder = 1, hidden = false) => ({
  id,
  groupId,
  name,
  sortOrder,
  hidden,
  potId: null,
});
const categories = [
  category('food', 'g1', 'Groceries'),
  category('eat', 'g1', 'Eating out', 2),
  category('fun', 'g1', 'Fun money', 3),
  category('old', 'g1', 'Old', 4, true),
  category('rent', 'g2', 'Rent'),
];
const line = (id: string, available: number) => ({ id, available });
const budget = { month: currentMonth(), groups: [{ categories: [line('food', 30000), line('eat', -500), line('fun', 5000)] }] };
const bankAccount = account({
  id: 'bank',
  name: 'Monzo',
  bank: { provider: 'monzo', status: 'linked', institutionId: 'monzo', institutionName: 'Monzo' },
});
const cash = account({ id: 'cash', name: 'Cash' });
const tx = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  accountId: 'bank',
  date: '2026-12-14',
  amount: -1250,
  payee: id,
  memo: '',
  note: '',
  tags: [],
  categoryId: 'eat',
  transferAccountId: null,
  source: 'manual',
  recurringId: null,
  splits: [],
  awaitingBank: true,
  ...extra,
});
const base = (extra: Record<string, unknown> = {}) =>
  mockApi({
    'GET /api/accounts': [account({ id: 'closed', closed: true }), cash, bankAccount],
    'GET /api/categories': { groups, categories },
    [`GET /api/budget/${currentMonth()}`]: budget,
    'GET /api/payees': [],
    'GET /api/dashboard': {
      period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
      billsAtRisk: [],
      upcoming: [],
      uncategorised: 0,
      month: '2026-12',
      uncategorisedPending: 0,
    },
    'GET /api/transactions/awaiting': [],
    ...extra,
  });

afterEach(() => vi.unstubAllGlobals());

const phone = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));

describe('adding a transaction by hand', () => {
  it('picks the first open account the bank sends transactions for', () => {
    expect(defaultAccount([cash, bankAccount] as never)?.id).toBe('bank');
    expect(defaultAccount([cash] as never)?.id).toBe('cash');
    expect(defaultAccount([])).toBeUndefined();
  });

  it('opens from the round button on a phone, and from the home page on a laptop', async () => {
    phone();
    base();
    const { user, unmount } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Add a transaction' }));
    expect(await screen.findByRole('heading', { name: 'Add a transaction' })).toBeInTheDocument();
    // Not on the page it opens.
    expect(screen.queryByRole('link', { name: 'Add a transaction' })).not.toBeInTheDocument();
    unmount();
    vi.unstubAllGlobals();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByRole('heading', { name: 'Add a transaction' })).toBeInTheDocument();
  });

  it('says what’s missing, then adds it, with a category found by searching that shows what’s left', async () => {
    const api = base({ 'POST /api/transactions/by-hand': tx('Pret', { id: 'new' }) });
    const { user } = renderApp('/add');
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }));
    expect(screen.getByText('Enter how much it was')).toBeInTheDocument();
    expect(screen.getByText('Who was it paid to?')).toBeInTheDocument();
    // Under the field, as well as in it.
    expect(screen.getAllByText('Choose a category')).toHaveLength(2);
    expect(api.sent('POST', '/api/transactions/by-hand')).toHaveLength(0);

    await user.type(screen.getByLabelText('Amount'), '12.50');
    await user.type(screen.getByLabelText('Paid to'), 'Pret');
    await user.click(screen.getByRole('button', { name: 'Category' }));
    const list = await screen.findByRole('listbox', { name: 'Categories' });
    expect(within(list).getByRole('option', { name: /Groceries/ })).toHaveTextContent('Groceries£300.00');
    // Hidden categories aren't offered, and income only for money in.
    expect(within(list).queryByText('Old')).not.toBeInTheDocument();
    expect(within(list).queryByText('Ready to Assign')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Search categories'), 'zzz');
    expect(screen.getByText('No category matches')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search categories'));
    await user.type(screen.getByLabelText('Search categories'), 'bill');
    expect(within(list).getByRole('option', { name: /Rent/ })).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search categories'));
    await user.type(screen.getByLabelText('Search categories'), 'eat');
    await user.click(within(list).getByRole('option', { name: /Eating out/ }));
    expect(screen.getByRole('button', { name: 'Category' })).toHaveTextContent('Eating out · -£5.00 left');

    await user.type(screen.getByLabelText('Note'), ' Lunch ');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    await waitFor(() => expect(api.sent('POST', '/api/transactions/by-hand')).toHaveLength(1));
    expect(api.sent('POST', '/api/transactions/by-hand')[0]?.body).toEqual({
      accountId: 'bank',
      date: toIsoDate(new Date()),
      amount: -1250,
      payee: 'Pret',
      note: 'Lunch',
      categoryId: 'eat',
      splits: [],
    });
    expect(await screen.findByText('Added. It waits on the home page until the bank’s transaction pairs with it.')).toBeInTheDocument();
  });

  it('adds money in, to another account and date, and says when it paired at once or didn’t need to', async () => {
    const replies = [tx('Pay', { awaitingBank: false, source: 'bank' }), tx('Gift', { awaitingBank: false })];
    const api = base({ 'POST /api/transactions/by-hand': () => replies.shift() });
    const { user, unmount } = renderApp('/add');
    await user.click(await screen.findByText('Paid in'));
    await user.type(screen.getByLabelText('Amount'), '2000');
    await user.type(screen.getByLabelText('Paid to'), 'Work');
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: 'Ready to Assign' }));
    const date = screen.getByLabelText('Date');
    // Clearing it keeps the date it had.
    fireEvent.change(date, { target: { value: '' } });
    fireEvent.change(date, { target: { value: '2026-12-01' } });
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByText('Added, and paired with the bank’s transaction')).toBeInTheDocument();
    expect(api.sent('POST', '/api/transactions/by-hand')[0]?.body).toMatchObject({
      amount: 200000,
      categoryId: 'income',
      date: '2026-12-01',
    });

    unmount();
    renderApp('/add');
    await user.type(await screen.findByLabelText('Amount'), '5');
    await user.type(screen.getByLabelText('Paid to'), 'Gran');
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: /Fun money/ }));
    await user.click(screen.getByLabelText('Account'));
    await user.click(await screen.findByTitle('Cash'));
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByText('Added')).toBeInTheDocument();
    expect(api.sent('POST', '/api/transactions/by-hand')[1]?.body).toMatchObject({ accountId: 'cash', amount: -500 });
  });

  it('splits between categories and payees, and only adds once the parts add up', async () => {
    const api = base({ 'POST /api/transactions/by-hand': tx('Tesco') });
    const { user } = renderApp('/add');
    await user.type(await screen.findByLabelText('Amount'), '30');
    await user.type(screen.getByLabelText('Paid to'), 'Tesco');
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: /Groceries/ }));
    await user.click(screen.getByRole('button', { name: 'Split between categories or payees' }));
    // The first part starts with what was chosen.
    expect(screen.getByRole('button', { name: 'Category for part 1' })).toHaveTextContent('Groceries');
    expect(screen.getByLabelText('Amount for part 1')).toHaveValue('30.00');
    expect(screen.getByTestId('split-left')).toHaveTextContent('The parts add up');
    await user.click(screen.getByRole('button', { name: 'Add another part' }));
    await user.click(screen.getByRole('button', { name: 'Remove part 3' }));
    await user.clear(screen.getByLabelText('Amount for part 1'));
    await user.type(screen.getByLabelText('Amount for part 1'), '20');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(screen.getByTestId('split-left')).toHaveTextContent('£10.00 still to split');
    expect(screen.getAllByText('Choose a category')).toHaveLength(2);
    expect(screen.getByText('Enter how much')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount for part 2')).toHaveAttribute('placeholder', '10.00');
    await user.type(screen.getByLabelText('Amount for part 2'), '15');
    expect(screen.getByTestId('split-left')).toHaveTextContent('£5.00 too much');
    await user.clear(screen.getByLabelText('Amount for part 2'));
    expect(screen.getByLabelText('Amount for part 2')).toHaveAttribute('placeholder', '10.00');
    await user.type(screen.getByLabelText('Amount for part 2'), '10');
    await user.click(screen.getByRole('button', { name: 'Category for part 2' }));
    await user.click(await screen.findByRole('option', { name: /Fun money/ }));
    await user.type(screen.getByLabelText('Paid to, for part 2'), 'Toy shop');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    await waitFor(() => expect(api.sent('POST', '/api/transactions/by-hand')).toHaveLength(1));
    expect(api.sent('POST', '/api/transactions/by-hand')[0]?.body).toMatchObject({
      amount: -3000,
      categoryId: null,
      splits: [
        { categoryId: 'food', amount: -2000, payee: '' },
        { categoryId: 'fun', amount: -1000, payee: 'Toy shop' },
      ],
    });
  });

  it('goes back to one category when a split is down to one part, and starts a split empty without an amount', async () => {
    base();
    const { user } = renderApp('/add');
    await user.click(await screen.findByRole('button', { name: 'Split between categories or payees' }));
    expect(screen.getByLabelText('Amount for part 1')).toHaveValue('');
    expect(screen.getByLabelText('Amount for part 2')).toHaveAttribute('placeholder', '0.00');
    await user.click(screen.getByRole('button', { name: 'Remove part 1' }));
    expect(screen.getByRole('button', { name: 'Category' })).toBeInTheDocument();
  });

  it('stays on the form when adding fails, and copes without categories or a budget', async () => {
    mockApi({
      'GET /api/accounts': [bankAccount],
      'GET /api/payees': [],
      'POST /api/transactions/by-hand': { status: 500, body: { error: 'Database is down' } },
    });
    const { user } = renderApp('/add');
    await user.click(await screen.findByRole('button', { name: 'Category' }));
    expect(await screen.findByText('No category matches')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByText('Paid in'));
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: 'Ready to Assign' }));
    await user.type(screen.getByLabelText('Amount'), '1');
    await user.type(screen.getByLabelText('Paid to'), 'Shop');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByText('Database is down')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add a transaction' })).toBeInTheDocument();
  });

  it('asks for an account when there is none to put it in', async () => {
    base({ 'GET /api/accounts': [] });
    const { user } = renderApp('/add');
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }));
    expect(screen.getByText('Choose an account')).toBeInTheDocument();
  });
});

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
    tx('TESCO STORES', { id: 'b1', amount: -3200, source: 'bank', awaitingBank: false, accountId: 'gone' }),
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
      'GET /api/transactions/pret/pair-options': [tx('PRET', { id: 'b3', source: 'bank', awaitingBank: false })],
      'GET /api/transactions/split/pair-options': options,
      'POST /api/transactions/pret/pair': tx('Pret', { awaitingBank: false }),
      'POST /api/transactions/split/pair': tx('Tesco', { awaitingBank: false }),
    });
    const { user } = renderApp('/');
    const card = await screen.findByTestId('waiting-for-bank');
    expect(within(card).getByTestId('waiting-Tesco')).toHaveTextContent('Split · 14 Dec 2026 · Monzo');
    expect(within(card).getByTestId('waiting-Pay')).toHaveTextContent('Ready to Assign');
    expect(within(card).getByTestId('waiting-Odd')).toHaveTextContent('No category');
    expect(within(card).getByTestId('waiting-Pret')).toHaveTextContent('Eating out');

    await user.click(within(card).getByTestId('waiting-Pret'));
    expect(await screen.findByText('Pair “Pret”, £12.50')).toBeInTheDocument();
    await user.click(await screen.findByTestId('option-PRET'));
    await waitFor(() => expect(api.sent('POST', '/api/transactions/pret/pair')[0]?.body).toEqual({ bankTransactionId: 'b3' }));
    expect(await screen.findByText('Paired with the bank’s transaction')).toBeInTheDocument();

    // A split whose amount matches pairs straight away.
    await user.click(screen.getByTestId('waiting-Tesco'));
    expect(await screen.findByTestId('option-TESCO STORES')).toHaveTextContent('14 Dec 2026 ·');
    await user.click(screen.getByTestId('option-TESCO'));
    await waitFor(() => expect(api.sent('POST', '/api/transactions/split/pair')[0]?.body).toEqual({ bankTransactionId: 'b2' }));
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
    expect(screen.getByLabelText('Paid to')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Remove part 1' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pair with the bank’s transaction' }));
    expect(screen.getByTestId('split-left')).toHaveTextContent('£2.00 still to split');
    await user.clear(screen.getByLabelText('Amount for part 1'));
    await user.type(screen.getByLabelText('Amount for part 1'), '22');
    await user.click(screen.getByRole('button', { name: 'Pair with the bank’s transaction' }));
    await waitFor(() => expect(api.sent('POST', '/api/transactions/split/pair')).toHaveLength(1));
    expect(api.sent('POST', '/api/transactions/split/pair')[0]?.body).toEqual({
      bankTransactionId: 'b1',
      splits: [
        { categoryId: 'food', amount: -2200, payee: '' },
        { categoryId: 'fun', amount: -1000, payee: 'Toy shop' },
      ],
    });
    expect(await screen.findByText('Paired with the bank’s transaction')).toBeInTheDocument();
  });

  it('pairs one with a payment the bank hasn’t settled yet, but not a split whose amount differs', async () => {
    const pending = (payee: string, amount: number, accountId = 'bank') => ({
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
    const api = base({
      'GET /api/transactions/awaiting': [tx('Pret', { id: 'pret' }), split],
      'GET /api/transactions/pret/pair-options': [],
      'GET /api/transactions/pret/pending-options': [pending('PRET A MANGER', -1250), pending('Other', -1250, 'elsewhere')],
      'GET /api/transactions/split/pair-options': [],
      'GET /api/transactions/split/pending-options': [pending('TESCO', -3100)],
      'POST /api/transactions/pret/pair-pending': tx('Pret', { pendingImportId: 'p-PRET A MANGER' }),
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByTestId('waiting-Pret'));
    const option = await screen.findByTestId('pending-option-PRET A MANGER');
    expect(option).toHaveTextContent('Pending');
    expect(option).toHaveTextContent('15 Dec 2026 · Monzo');
    // No message that nothing could be it.
    expect(screen.queryByText(/It pairs by itself when the bank’s arrives/)).not.toBeInTheDocument();
    await user.click(option);
    await waitFor(() =>
      expect(api.sent('POST', '/api/transactions/pret/pair-pending')[0]?.body).toEqual({ accountId: 'bank', importId: 'p-PRET A MANGER' }),
    );
    expect(await screen.findByText('Paired with the pending payment. It counts once the payment settles.')).toBeInTheDocument();

    await user.click(screen.getByTestId('waiting-Tesco'));
    const tesco = await screen.findByTestId('pending-option-TESCO');
    expect(tesco).toBeDisabled();
    expect(tesco).toHaveTextContent('A different amount: pair the split once it settles');
  });

  it('says when it paired with a pending payment as it was added', async () => {
    base({ 'POST /api/transactions/by-hand': tx('Pret', { pendingImportId: 'p1' }) });
    const { user } = renderApp('/add?account=cash');
    expect(await screen.findByLabelText('Account', { selector: 'input' }).then((input) => input.closest('.ant-select'))).toHaveTextContent(
      'Cash',
    );
    await user.type(screen.getByLabelText('Amount'), '12.50');
    await user.type(screen.getByLabelText('Paid to'), 'Pret');
    await user.click(screen.getByRole('button', { name: 'Category' }));
    await user.click(await screen.findByRole('option', { name: /Fun money/ }));
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(
      await screen.findByText('Added, and paired with a payment the bank hasn’t settled yet. It counts once the payment settles.'),
    ).toBeInTheDocument();
  });

  it('says when the split to change has gone, or there’s nothing to pair with yet', async () => {
    base({ 'GET /api/transactions/awaiting': [tx('Pret', { id: 'pret' })], 'GET /api/transactions/pret/pair-options': [] });
    const { user, unmount } = renderApp('/add?pair=split&with=b1');
    expect(await screen.findByText(/That transaction has been paired already/)).toBeInTheDocument();
    unmount();
    renderApp('/');
    await user.click(await screen.findByTestId('waiting-Pret'));
    expect(await screen.findByText(/It pairs by itself when the bank’s arrives/)).toBeInTheDocument();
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
    await waitFor(() => expect(api.sent('POST', '/api/transactions/c1/keep')).toHaveLength(1));
    await user.click(screen.getByTestId('waiting-Mistake'));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click((await screen.findAllByRole('button', { name: 'Delete' })).at(-1) as HTMLElement);
    await waitFor(() => expect(api.sent('DELETE', '/api/transactions/m1')).toHaveLength(1));
  });

  it('changes the parts of money coming in, and closes the lists without picking', async () => {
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
      'GET /api/transactions/in/pair-options': [tx('REFUND', { id: 'b9', amount: 3100, source: 'bank', awaitingBank: false })],
      'POST /api/transactions/in/pair': income,
    });
    const { user, unmount } = renderApp('/add?pair=in&with=b9');
    await user.clear(await screen.findByLabelText('Amount for part 2'));
    await user.type(screen.getByLabelText('Amount for part 2'), '11');
    await user.click(screen.getByRole('button', { name: 'Category for part 2' }));
    await user.click(await screen.findByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Pair with the bank’s transaction' }));
    await waitFor(() => expect(api.sent('POST', '/api/transactions/in/pair')).toHaveLength(1));
    expect(api.sent('POST', '/api/transactions/in/pair')[0]?.body.splits.map((part: { amount: number }) => part.amount)).toEqual([
      2000, 1100,
    ]);
    unmount();
    renderApp('/');
    await user.click(await screen.findByTestId('waiting-Refund'));
    await user.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('option-REFUND')).not.toBeInTheDocument());
  });

  it('lists them before the accounts and categories have loaded', async () => {
    mockApi({
      'GET /api/transactions/awaiting': [tx('Pret')],
      'GET /api/dashboard': {
        period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
        billsAtRisk: [],
        upcoming: [],
        uncategorised: 0,
        month: '2026-12',
        uncategorisedPending: 0,
      },
    });
    renderApp('/');
    expect(await screen.findByTestId('waiting-Pret')).toHaveTextContent('No category · 14 Dec 2026 ·');
  });

  it('shows the pairing list along the bottom on a phone', async () => {
    phone();
    base({ 'GET /api/transactions/awaiting': [tx('Pret', { id: 'pret' })], 'GET /api/transactions/pret/pair-options': [] });
    const { user } = renderApp('/');
    await user.click(await screen.findByTestId('waiting-Pret'));
    await waitFor(() => expect(document.querySelector('.ant-drawer-bottom')).not.toBeNull());
  });
});
