import { formatDate } from '#src/lib/format.ts';
import type { RecentTransaction } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { account, choose, closeDialog, mockApi, page, pendingPayment, renderApp, transaction } from './support/harness.tsx';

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

const order = () => screen.getAllByTestId(/^recent-/).map((item) => item.dataset['testid']);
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
      transaction({ id: 'pay', payee: 'Acme', amount: 250_000, categoryId: 'income' }),
      transaction({ categoryId: 'food' }),
      SPLIT,
      transaction({ id: 'odd', payee: 'Mystery' }),
    ]);
    renderApp('/');
    const list = await screen.findByTestId('recent');
    expect(screen.getByRole('heading', { name: 'Recent' })).toBeInTheDocument();
    expect(list).toHaveTextContent(`${formatDate('2026-12-13')}Card shopChoose category for Card shopPending-£4.50`);
    expect(list).toHaveTextContent(`${formatDate('2026-12-03')}AcmeReady to Assign£2,500.00`);
    expect(list).toHaveTextContent(`${formatDate('2026-12-03')}CafeFood-£4.50`);
    expect(await row('Big shop')).toHaveTextContent('Split: Food, Fun (Toys), Transfer: Savings');
    expect(within(list).getByRole('link', { name: 'Cafe' })).toHaveAttribute('href', '/transactions?q=payee%20%3D%20Cafe');
    expect(within(list).getByRole('link', { name: 'Choose category for Mystery' })).toHaveAttribute('href', '/categorise/odd');
    expect(within(list).getByRole('link', { name: 'Choose category for Card shop' })).toHaveAttribute(
      'href',
      `/categorise/${encodeURIComponent('pending:acc-1:p1')}`,
    );
    expect(within(list).queryByRole('link', { name: 'Choose category for Cafe' })).not.toBeInTheDocument();
  });

  it('stays when there’s nothing to list, and says when categories can’t be read', async () => {
    setup([]);
    const { unmount } = renderApp('/');
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument();
    unmount();
    setup([transaction()], { 'GET /api/categories': { status: 500, body: { error: 'Categories broke' } } });
    renderApp('/');
    expect(await screen.findByText('Couldn’t load your recent transactions', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('edits a transaction’s details and category, showing them straight away', async () => {
    const api = setup(
      [pendingPayment({ categoryId: 'fun' }), transaction({ categoryId: 'food' }), transaction({ id: 'odd', payee: 'Mystery' })],
      {
        'PATCH /api/transactions/t1': waiting,
      },
    );
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: `Edit Cafe, ${formatDate('2026-12-03')}` }));
    const form = await screen.findByRole('form', { name: 'Edit transaction' });
    await user.clear(within(form).getByLabelText('Payee'));
    await user.type(within(form).getByLabelText('Payee'), 'Corner cafe');
    await choose({ user, container: form, label: 'Category', option: 'Fun' });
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
      await user.click(await screen.findByRole('button', { name: `Edit Cafe, ${formatDate('2026-12-03')}` }));
      return screen.findByRole('form', { name: 'Edit transaction' });
    };
    await edit();
    await closeDialog(user);
    await closed();
    expect(api.sent('PATCH', '/api/transactions/t1')).toHaveLength(0);
    await user.click(within(await edit()).getByRole('button', { name: 'Save' }));
    await closed();
    expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).not.toHaveProperty('categoryId');
    const form = await edit();
    await choose({ user, container: form, label: 'Category', option: 'Transfer: Savings' });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await closed();
    const [, body] = api.bodies('PATCH', '/api/transactions/t1');
    expect(body).toMatchObject({ categoryId: 'transfer', transferAccountId: 'acc-2' });
    expect(body).not.toHaveProperty('payee');
  });

  it('opens the split from a split transaction’s details', async () => {
    const api = setup([pendingPayment({ categoryId: 'fun' }), SPLIT, transaction({ categoryId: 'food' })], {
      'PUT /api/transactions/big/splits': waiting,
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: `Edit Big shop, ${formatDate('2026-12-03')}` }));
    await user.click(await screen.findByRole('button', { name: 'Category' }));
    const panel = await screen.findByRole('dialog', { name: 'Split Big shop' });
    await user.click(within(panel).getByRole('button', { name: 'Undo split' }));
    await closed();
    await pill('Big shop', 'Choose category');
    expect(api.sent('PUT', '/api/transactions/big/splits')[0]?.body).toEqual({ splits: [] });
  });

  it('changes the category of a payment that’s still pending', async () => {
    const api = setup([pendingPayment({ categoryId: 'food' }), pendingPayment({ importId: 'p2', payee: 'Other' }), transaction()], {
      'PUT /api/pending/acc-1/p1': waiting,
    });
    const { user } = renderApp('/');
    const edit = async () => {
      await user.click(await screen.findByRole('button', { name: `Edit Card shop, ${formatDate('2026-12-13')}` }));
      return screen.findByRole('form', { name: 'Edit pending payment' });
    };
    await edit();
    await closeDialog(user);
    await closed();
    await user.click(within(await edit()).getByRole('button', { name: 'Save' }));
    await closed();
    expect(api.sent('PUT', '/api/pending/acc-1/p1')).toHaveLength(0);
    const form = await edit();
    await choose({ user, container: form, label: 'Category', option: 'Fun' });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await closed();
    await pill('Card shop', 'Fun');
    await pill('Other', 'Choose category');
    expect(api.sent('PUT', '/api/pending/acc-1/p1')[0]?.body).toEqual({ categoryId: 'fun', transferAccountId: null });
  });

  it('has nothing to edit on a pending payment typed in as a split', async () => {
    setup([pendingPayment({ categoryId: 'split', typedId: 'typed' })]);
    renderApp('/');
    expect(within(await row('Card shop')).getByText('Split')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });

  it('settles a pending payment straight away, below what’s still pending that day', async () => {
    const other = pendingPayment({ importId: 'p2', payee: 'Other' });
    const older = transaction({ categoryId: 'food' });
    const api = setup([pendingPayment(), other, older], {
      'POST /api/pending/acc-1/p1/settle': waiting,
    });
    const { user } = renderApp('/');
    expect(within(await row('Cafe')).queryByRole('button', { name: /^Settle/ })).not.toBeInTheDocument();
    await user.click(within(await row('Card shop')).getByRole('button', { name: 'Settle Card shop now' }));
    await waitFor(async () => {
      expect(within(await row('Card shop')).queryByText('Pending')).not.toBeInTheDocument();
    });
    expect(order()).toEqual(['recent-Other', 'recent-Card shop', 'recent-Cafe']);
    const settling = within(await row('Card shop'));
    expect(settling.queryByRole('button', { name: /^Settle/ })).not.toBeInTheDocument();
    expect(settling.getByRole('button', { name: /^Edit/ })).toBeDisabled();
    expect(settling.getByText('Choose category')).toBeInTheDocument();
    expect(settling.queryByRole('link', { name: 'Choose category for Card shop' })).not.toBeInTheDocument();
    expect(within(await row('Other')).getByText('Pending')).toBeInTheDocument();
    expect(api.sent('POST', '/api/pending/acc-1/p1/settle')).toHaveLength(1);
  });

  it('can be edited and categorised once settled, and is pending again if that fails', async () => {
    const list: RecentTransaction[] = [pendingPayment()];
    let isBroken = true;
    setup([], {
      'GET /api/dashboard': () => ({
        period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
        billsAtRisk: [],
        billsDue: [],
        upcoming: [],
        toCategorise: [],
        recent: [...list],
        month: '2026-12',
      }),
      'POST /api/pending/acc-1/p1/settle': () => {
        if (isBroken) {
          return { status: 500, body: { error: 'Settling broke' } };
        }
        list[0] = transaction({ id: 'new', payee: 'Card shop', date: '2026-12-13' });
        return list[0];
      },
    });
    const { user } = renderApp('/');
    const settle = async () => {
      await user.click(await screen.findByRole('button', { name: 'Settle Card shop now' }));
    };
    await settle();
    expect(await screen.findByText('Settling broke')).toBeInTheDocument();
    expect(within(await row('Card shop')).getByText('Pending')).toBeInTheDocument();
    isBroken = false;
    await settle();
    expect(await screen.findByRole('link', { name: 'Choose category for Card shop' })).toHaveAttribute('href', '/categorise/new');
    expect(screen.getByRole('button', { name: `Edit Card shop, ${formatDate('2026-12-13')}` })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /^Settle/ })).not.toBeInTheDocument();
  });

  it('takes a deleted transaction off the list straight away', async () => {
    setup([pendingPayment({ payee: 'Pending shop' }), transaction(), transaction({ id: 'other', payee: 'Kept' })], {
      'DELETE /api/transactions/t1': waiting,
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: `Edit Cafe, ${formatDate('2026-12-03')}` }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(order()).toEqual(['recent-Pending shop', 'recent-Kept']);
    });
  });
});
