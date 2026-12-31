import { BANK_SETS_AMOUNT_AND_DATE, hasText } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { deleteWarning } from '#src/components/domain/transactions/TransactionRow/delete-warning.ts';
import { account, choose, chooseMore, closeDialog, mockApi, onPhone, openMenu, page, renderApp, openMore } from './support/harness.tsx';

afterEach(() => vi.unstubAllGlobals());

const groups = [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }];

const categories = [{ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null }];

const tx = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  accountId: 'acc-1',
  date: '2026-12-02',
  amount: -120_000,
  payee: id,
  memo: '',
  note: '',
  tags: [],
  categoryId: null,
  transferAccountId: null,
  source: 'manual',
  recurringId: null,
  splits: [],
  ...extra,
});

describe('transactions', () => {
  it('warns what deleting a transaction also does', () => {
    const accounts = [account({ id: 'acc-2', name: 'Savings' })] as never;
    expect(deleteWarning(tx('', { transferAccountId: 'acc-2', source: 'bank' }) as never, accounts)).toBe(
      'Its other side in Savings goes too, or needs a category if it came from the bank. It came from the bank, and won’t be imported again if you link this account again. This can’t be undone.',
    );
    expect(deleteWarning(tx('Shop') as never, undefined)).toBe('This can’t be undone.');
  });

  it('edits a transaction’s date, payee, amount and memo', async () => {
    let saved = [
      tx('Landlord'),
      tx('Split shop', {
        categoryId: 'split',
        amount: -1000,
        splits: [
          { categoryId: 'rent', amount: -500, payee: '', transferAccountId: null },
          { categoryId: 'rent', amount: -500, payee: '', transferAccountId: null },
        ],
      }),
      tx('ATM', { categoryId: 'transfer', transferAccountId: 'acc-2', amount: -2000 }),
      tx('Wages', { amount: 5000, date: '2026-12-01' }),
    ];
    const api = mockApi({
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Cash' })],
      'GET /api/categories': { groups, categories },
      'GET /api/transactions': () => page(saved),
      'PATCH /api/transactions/Landlord': ({ body }: { body: Record<string, unknown> }) => {
        saved = saved.map((row) => (row.id === 'Landlord' ? { ...row, ...body } : row));
        return saved[0];
      },
      'PATCH /api/transactions/Wages': () => saved[3],
      'PATCH /api/transactions/ATM': () => saved[2],
    });
    const { user } = renderApp('/transactions');
    const edit = async (name: string) => {
      await openMenu(user, name);
      await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
      return screen.findByRole('form', { name: 'Edit transaction' });
    };

    let form = await edit('Split shop');
    expect(within(form).getByLabelText('Amount')).toBeDisabled();
    expect(within(form).getByText(/Undo the split to change the amount/)).toBeInTheDocument();
    await closeDialog(user);
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Edit transaction' })).not.toBeInTheDocument();
    });
    form = await edit('ATM');
    expect(within(form).getByText(/its other side in Cash changes to match/)).toBeInTheDocument();
    await closeDialog(user);
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Edit transaction' })).not.toBeInTheDocument();
    });

    form = await edit('Landlord');
    const amount = within(form).getByLabelText('Amount');
    await user.clear(amount);
    await user.type(amount, 'lots');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter an amount, like 12.50')).toBeInTheDocument();
    expect(api.sent('PATCH', '/api/transactions/Landlord')).toHaveLength(0);

    await user.clear(amount);
    await user.type(amount, '1250');
    await user.click(within(form).getByRole('radio', { name: 'Paid in' }).closest('label')!);
    const date = within(form).getByLabelText(/^Date/);
    await user.clear(date);
    await user.type(date, '2026-12-03');
    await user.clear(within(form).getByLabelText('Payee'));
    await user.type(within(form).getByLabelText('Payee'), ' Refund ');
    await user.type(within(form).getByLabelText('Memo'), ' Deposit back ');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/Landlord')[0]?.body).toEqual({
        date: '2026-12-03',
        payee: 'Refund',
        memo: 'Deposit back',
        note: '',
        tags: [],
        amount: 125_000,
      });
    });
    expect(await screen.findByTestId('transaction-Refund')).toBeInTheDocument();

    await edit('Wages');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/Wages')[0]?.body).toMatchObject({ amount: 5000 });
    });
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Edit transaction' })).not.toBeInTheDocument();
    });
    await edit('ATM');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/ATM')[0]?.body).toMatchObject({ amount: -2000 });
    });
  }, 30_000);

  it('leaves the amount and date to the bank in a linked account, and offers no way to delete', async () => {
    const api = mockApi({
      'GET /api/accounts': [account({ bank: { status: 'linked', lastSyncedAt: null, accessExpiresAt: null } })],
      'GET /api/categories': { groups, categories },
      'GET /api/transactions': page([tx('Landlord', { source: 'bank' })]),
      'PATCH /api/transactions/Landlord': tx('Landlord', { source: 'bank', note: 'Mine' }),
    });
    const { user } = renderApp('/transactions');
    await openMenu(user, 'Landlord');
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const form = within(await screen.findByRole('form', { name: 'Edit transaction' }));
    expect(form.getByLabelText('Amount')).toBeDisabled();
    expect(form.getByRole('radio', { name: 'Paid in' })).toBeDisabled();
    expect(form.getByLabelText(/^Date/)).toBeDisabled();
    expect(form.getByText(BANK_SETS_AMOUNT_AND_DATE)).toBeInTheDocument();
    expect(form.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await user.type(form.getByLabelText('Note'), 'Mine');
    await user.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/Landlord')[0]?.body).toEqual({
        payee: 'Landlord',
        memo: '',
        note: 'Mine',
        tags: [],
      });
    });
  });

  it('asks for a date when it’s been cleared on a phone', async () => {
    onPhone();
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/transactions': page([tx('Landlord')]),
      'PATCH /api/transactions/Landlord': () => new Promise(() => undefined),
    });
    const { user } = renderApp('/transactions');
    await chooseMore({ user, name: 'Landlord', item: 'Edit' });
    const form = await screen.findByRole('form', { name: 'Edit transaction' });
    fireEvent.change(within(form).getByLabelText('Date'), { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('Choose a date')).toBeInTheDocument();
    expect(api.sent('PATCH', '/api/transactions/Landlord')).toHaveLength(0);
  });

  it('edits a transaction before the accounts load', async () => {
    mockApi({
      'GET /api/accounts': { status: 500, body: { error: 'Down' } },
      'GET /api/categories': { groups, categories },
      'GET /api/transactions': page([tx('Landlord')]),
    });
    const { user } = renderApp('/transactions');
    await openMenu(user, 'Landlord');
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(await screen.findByRole('form', { name: 'Edit transaction' })).toBeInTheDocument();
  });
});

describe('accounts', () => {
  it('edits an account', async () => {
    const api = mockApi({
      'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
      'GET /api/bank/status': { enabled: false },
      'PATCH /api/accounts/acc-1': ({ body }: { body: Record<string, unknown> }) => account(body),
    });
    const { user } = renderApp('/accounts');
    await openMore({ user, name: 'Current' });
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    let dialog = await screen.findByRole('dialog');
    let name = within(dialog).getByLabelText(/^Name/);
    await user.clear(name);
    await user.type(name, ' '.repeat(3));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(api.sent('PATCH', '/api/accounts/acc-1')).toHaveLength(0);
    await closeDialog(user);
    await user.click(await screen.findByRole('button', { name: 'Leave' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await openMore({ user, name: 'Current' });
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    dialog = await screen.findByRole('dialog');
    name = within(dialog).getByLabelText(/^Name/);

    await user.clear(name);
    await user.type(name, 'Joint');
    await choose({ user, container: dialog, label: 'Type', option: 'Savings' });
    await user.click(within(dialog).getByLabelText(/Include in budget/));
    await user.click(within(dialog).getByLabelText(/Closed/));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/accounts/acc-1')[0]?.body).toEqual({
        name: 'Joint',
        type: 'savings',
        onBudget: false,
        closed: true,
        withdrawalsFrom: null,
      });
    });
  });

  it('shows when the bank’s balance differs, and matches it', async () => {
    let saved = [account({ balance: 10_000, bankBalance: 12_500 }), account({ id: 'acc-2', name: 'Savings' })];
    const api = mockApi({
      'GET /api/accounts': () => saved,
      'GET /api/bank/status': { enabled: false },
      'POST /api/accounts/acc-1/reconcile': () => {
        saved = [account({ balance: 12_500, bankBalance: 12_500 }), saved[1]!];
        return saved[0];
      },
    });
    const { user } = renderApp('/accounts');
    const check = await screen.findByTestId('balance-check');
    expect(check).toHaveTextContent('Bank says £125.00');
    await user.click(within(check).getByRole('button', { name: /^Match bank/ }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/accounts/acc-1/reconcile')).toHaveLength(1);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('balance-check')).not.toBeInTheDocument();
    });
  });

  it('asks for a credit card’s balance as a negative amount', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/bank/status': { enabled: false } });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'Add account' }));
    const dialog = await screen.findByRole('dialog');
    await choose({ user, container: dialog, label: 'Type', option: 'Credit card' });
    expect(within(dialog).getByText(/as a negative amount/)).toBeInTheDocument();
  });
});

describe('notes and tags', () => {
  it('adds a note and tags, shows them, and filters by tag', async () => {
    let saved = [tx('Cafe', { note: 'With Sam\nPaid back', tags: ['work'] }), tx('Train')];
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/categories': { groups, categories },
      'GET /api/tags': [{ tag: 'work', count: 1 }],
      'GET /api/transactions': ({ query }: { query: URLSearchParams }) =>
        page(
          saved.filter((row) => {
            const tag = /^tag = (\w+)$/.exec(query.get('q') ?? '')?.[1];
            return !hasText(tag) || (row.tags as string[]).includes(tag);
          }),
        ),
      'PATCH /api/transactions/Train': ({ body }: { body: Record<string, unknown> }) => {
        saved = saved.map((row) => (row.id === 'Train' ? { ...row, ...body } : row));
        return saved[1];
      },
    });
    const { user } = renderApp('/transactions');
    const cafe = await screen.findByTestId('transaction-Cafe');
    expect(within(cafe).getByTestId('note')).toHaveTextContent('With Sam Paid back');

    await openMenu(user, 'Train');
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const form = await screen.findByRole('form', { name: 'Edit transaction' });
    await user.type(within(form).getByLabelText('Note'), ' Client visit ');
    const tags = within(form).getByLabelText('Tags', { selector: 'input' });
    await user.type(tags, 'wo');
    await user.click(await screen.findByRole('option', { name: 'work' }));
    await user.type(tags, '#Travel,TRAVEL,');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/Train')[0]?.body).toMatchObject({ note: 'Client visit', tags: ['work', 'travel'] });
    });

    const train = await screen.findByTestId('transaction-Train');
    await user.click(await within(train).findByRole('button', { name: 'Show transactions tagged travel' }));
    expect(await screen.findByRole('combobox', { name: 'Search transactions' })).toHaveValue('tag = travel');
    await waitFor(() => {
      expect(screen.queryByTestId('transaction-Cafe')).not.toBeInTheDocument();
    });
    expect(api.sent('GET', '/api/transactions').at(-1)?.query.get('q')).toBe('tag = travel');
    await user.clear(screen.getByRole('combobox', { name: 'Search transactions' }));
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('transaction-Cafe')).toBeInTheDocument();
  }, 30_000);
});
