import type { RecentTransaction } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { account, choose, closeDialog, mockApi, page, pendingPayment, renderApp, transaction } from './harness.tsx';

const categories = {
  groups: [{ id: 'g1', name: 'Everyday', sortOrder: 0, potId: null }],
  categories: [
    { id: 'food', groupId: 'g1', name: 'Food', sortOrder: 0 },
    { id: 'fun', groupId: 'g1', name: 'Fun', sortOrder: 1 },
  ],
};

const SPLIT = transaction({
  id: 'big',
  payee: 'Big shop',
  amount: -3000,
  categoryId: 'split',
  splits: [
    { categoryId: 'food', amount: -2000, payee: '', transferAccountId: null },
    { categoryId: 'fun', amount: -600, payee: 'Toys', transferAccountId: null },
    { categoryId: 'transfer', amount: -400, payee: '', transferAccountId: 'acc-2' },
  ],
});

function setup(recent: RecentTransaction[], extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
    'GET /api/categories': categories,
    'GET /api/tags': [],
    'GET /api/payees': [],
    'GET /api/pending': recent.filter((item) => 'importId' in item),
    'GET /api/transactions': page([]),
    'GET /api/dashboard': {
      period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
      billsAtRisk: [],
      billsDue: [],
      upcoming: [],
      toCategorise: [],
      recent,
      month: '2026-12',
    },
    'GET /api/settings/dashboard': { order: ['uncategorised'], hidden: [], categories: [] },
    ...extra,
  });
}

/** Never answers, so what shows is what was changed on screen. */
const waiting = () => new Promise(() => undefined);

const row = (payee: string) => screen.findByTestId(`recent-${payee}`);
const pill = async (payee: string, name: string) =>
  waitFor(async () => {
    expect(within(await row(payee)).getByText(name)).toBeInTheDocument();
  });
const closed = () =>
  waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

describe('the Recent card', () => {
  it('lists the latest transactions, each with its category', async () => {
    setup([
      pendingPayment(),
      transaction({ id: 'pay', payee: 'Acme', amount: 250000, categoryId: 'income' }),
      transaction({ categoryId: 'food' }),
      SPLIT,
      transaction({ id: 'odd', payee: 'Mystery' }),
    ]);
    renderApp('/');
    const list = await screen.findByTestId('recent');
    expect(screen.getByRole('heading', { name: 'Recent' })).toBeInTheDocument();
    expect(list).toHaveTextContent('13 Dec 2026Card shopUncategorisedPending-£4.50');
    expect(list).toHaveTextContent('3 Dec 2026AcmeReady to Assign£2,500.00');
    expect(list).toHaveTextContent('3 Dec 2026CafeFood-£4.50');
    expect(within(await row('Big shop')).getByText('Split')).toHaveAttribute('title', 'Food, Fun (Toys), Transfer: Savings');
    expect(within(list).getByRole('link', { name: 'Cafe' })).toHaveAttribute('href', '/transactions?q=payee%20%3D%20Cafe');
    // One with no category opens the panel for choosing it, as does a pending one.
    expect(within(list).getByRole('link', { name: 'Categorise Mystery' })).toHaveAttribute('href', '/categorise/odd');
    expect(within(list).getByRole('link', { name: 'Categorise Card shop' })).toHaveAttribute(
      'href',
      `/categorise/${encodeURIComponent('pending:acc-1:p1')}`,
    );
    expect(within(list).queryByRole('link', { name: 'Categorise Cafe' })).not.toBeInTheDocument();
  });

  it('stays when there’s nothing to list, and says when categories can’t be read', async () => {
    setup([]);
    const { unmount } = renderApp('/');
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument();
    unmount();
    setup([transaction()], { 'GET /api/categories': { status: 500, body: { error: 'Categories broke' } } });
    renderApp('/');
    expect(await screen.findByText('Categories broke', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('edits a transaction’s details and category, showing them straight away', async () => {
    const api = setup(
      [pendingPayment({ categoryId: 'fun' }), transaction({ categoryId: 'food' }), transaction({ id: 'odd', payee: 'Mystery' })],
      {
        'PATCH /api/transactions/t1': waiting,
      },
    );
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Edit Cafe, 3 Dec 2026' }));
    const form = await screen.findByRole('form', { name: 'Edit transaction' });
    await user.clear(within(form).getByLabelText('Payee'));
    await user.type(within(form).getByLabelText('Payee'), 'Corner cafe');
    await choose(user, form, 'Category', 'Fun');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await closed();
    await pill('Corner cafe', 'Fun');
    expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({
      date: '2026-12-03',
      payee: 'Corner cafe',
      memo: '',
      note: '',
      tags: [],
      amount: -450,
      categoryId: 'fun',
      transferAccountId: null,
    });
  });

  it('leaves the category out when it hasn’t changed, and the payee when it becomes a transfer', async () => {
    const api = setup([transaction({ categoryId: 'food' })], { 'PATCH /api/transactions/t1': {} });
    const { user } = renderApp('/');
    const edit = async () => {
      await user.click(await screen.findByRole('button', { name: 'Edit Cafe, 3 Dec 2026' }));
      return screen.findByRole('form', { name: 'Edit transaction' });
    };
    // Closed without saving, nothing is sent.
    await edit();
    await closeDialog(user);
    await closed();
    expect(api.sent('PATCH', '/api/transactions/t1')).toHaveLength(0);
    await user.click(within(await edit()).getByRole('button', { name: 'Save' }));
    await closed();
    expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).not.toHaveProperty('categoryId');
    const form = await edit();
    await choose(user, form, 'Category', 'Transfer: Savings');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await closed();
    const body = api.sent('PATCH', '/api/transactions/t1')[1]?.body;
    expect(body).toMatchObject({ categoryId: 'transfer', transferAccountId: 'acc-2' });
    expect(body).not.toHaveProperty('payee');
  });

  it('opens the split from a split transaction’s details', async () => {
    const api = setup([pendingPayment({ categoryId: 'fun' }), SPLIT, transaction({ categoryId: 'food' })], {
      'PUT /api/transactions/big/splits': waiting,
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Edit Big shop, 3 Dec 2026' }));
    await user.click(await screen.findByRole('button', { name: 'Category' }));
    const panel = await screen.findByRole('dialog', { name: 'Split across categories' });
    await user.click(within(panel).getByRole('button', { name: 'Undo split' }));
    await closed();
    await pill('Big shop', 'Uncategorised');
    expect(api.sent('PUT', '/api/transactions/big/splits')[0]?.body).toEqual({ splits: [] });
  });

  it('changes the category of a payment that’s still pending', async () => {
    const api = setup([pendingPayment({ categoryId: 'food' }), pendingPayment({ importId: 'p2', payee: 'Other' }), transaction()], {
      'PUT /api/pending/acc-1/p1': waiting,
    });
    const { user } = renderApp('/');
    const edit = async () => {
      await user.click(await screen.findByRole('button', { name: 'Edit Card shop, 13 Dec 2026' }));
      return screen.findByRole('form', { name: 'Edit pending payment' });
    };
    await edit();
    await closeDialog(user);
    await closed();
    // Saved as it was, nothing is sent.
    await user.click(within(await edit()).getByRole('button', { name: 'Save' }));
    await closed();
    expect(api.sent('PUT', '/api/pending/acc-1/p1')).toHaveLength(0);
    const form = await edit();
    await choose(user, form, 'Category', 'Fun');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await closed();
    await pill('Card shop', 'Fun');
    await pill('Other', 'Uncategorised');
    expect(api.sent('PUT', '/api/pending/acc-1/p1')[0]?.body).toEqual({ categoryId: 'fun', transferAccountId: null });
  });

  it('has nothing to edit on a pending payment typed in as a split', async () => {
    setup([pendingPayment({ categoryId: 'split', typedId: 'typed' })]);
    renderApp('/');
    expect(within(await row('Card shop')).getByText('Split')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });
});
