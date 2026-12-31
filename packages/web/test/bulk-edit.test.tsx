import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { POT_SYNC_DELAY_MS } from '#src/pot-sync/schedule-pot-sync.ts';
import { account, choose, mockApi, page, renderApp } from './support/harness.tsx';

const groups = [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }];
const categories = [{ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null }];
const tx = ({ id, payee, extra = {} }: { id: string; payee: string; extra?: Record<string, unknown> }) => ({
  id,
  accountId: 'acc-1',
  date: '2026-12-02',
  amount: -1000,
  payee,
  memo: '',
  note: '',
  tags: [],
  categoryId: null,
  source: 'bank',
  ...extra,
});
const transactions = [
  tx({ id: 't1', payee: 'Landlord', extra: { tags: ['home'] } }),
  tx({ id: 't2', payee: 'Shop', extra: { source: 'manual' } }),
  tx({ id: 't3', payee: 'Cafe' }),
];

function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
    'GET /api/categories': { groups, categories },
    'GET /api/transactions': page(transactions),
    'GET /api/tags': [{ tag: 'home', count: 1 }],
    'POST /api/transactions/bulk': { changed: 2, skipped: [] },
    'POST /api/transactions/bulk-delete': { changed: 1, skipped: [{ id: 't2', reason: 'Transaction t2 not found' }] },
    ...extra,
  });
}

describe('bulk editing transactions', () => {
  it('changes the category, payee and tags of those chosen, and only what’s filled in', async () => {
    const api = setup();
    const { user } = renderApp('/transactions?accountId=all');
    await screen.findByTestId('transaction-Landlord');
    expect(screen.queryByRole('toolbar', { name: 'Chosen transactions' })).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('Choose Landlord'));
    await user.click(screen.getByLabelText('Choose Shop'));
    const toolbar = screen.getByRole('toolbar', { name: 'Chosen transactions' });
    expect(toolbar).toHaveTextContent('2 chosen');
    expect(screen.getByLabelText('Choose all shown')).not.toBeChecked();

    await user.click(within(toolbar).getByRole('button', { name: /Edit/ }));
    const form = await screen.findByRole('form', { name: 'Edit transactions' });
    const save = within(form).getByRole('button', { name: 'Save' });
    await user.click(save);
    expect(within(form).getByText('Fill in what to change')).toBeInTheDocument();
    await choose({ user, container: form, label: 'Category', option: 'Rent' });
    await user.type(within(form).getByLabelText('Payee'), ' Landlords ');
    await user.type(within(form).getByLabelText('Add tags', { selector: 'input' }), 'Bills,');
    await choose({ user, container: form, label: 'Take off tags', option: 'home' });
    await user.click(save);
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/bulk')[0]?.body).toEqual({
        ids: ['t1', 't2'],
        categoryId: 'rent',
        transferAccountId: null,
        payee: 'Landlords',
        addTags: ['bills'],
        removeTags: ['home'],
      });
    });
    expect(await screen.findByText('Changed 2 transactions')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('toolbar', { name: 'Chosen transactions' })).not.toBeInTheDocument();
    });
  });

  it('can make them uncategorised, or transfers, and closes without changing anything', async () => {
    const api = setup();
    const { user } = renderApp('/transactions?accountId=all');
    await screen.findByTestId('transaction-Cafe');
    await user.click(screen.getByLabelText('Choose Cafe'));
    const toolbar = screen.getByRole('toolbar', { name: 'Chosen transactions' });
    expect(toolbar).toHaveTextContent('1 chosen');

    await user.click(within(toolbar).getByRole('button', { name: /Edit/ }));
    let form = await screen.findByRole('form', { name: 'Edit transactions' });
    expect(within(form).queryByLabelText('Take off tags')).not.toBeInTheDocument();
    await choose({ user, container: form, label: 'Category', option: 'Uncategorised' });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/bulk')[0]?.body).toEqual({ ids: ['t3'], categoryId: null, transferAccountId: null });
    });

    await user.click(await screen.findByLabelText('Choose Cafe'));
    await user.click(within(screen.getByRole('toolbar', { name: 'Chosen transactions' })).getByRole('button', { name: /Edit/ }));
    form = await screen.findByRole('form', { name: 'Edit transactions' });
    await user.type(within(form).getByLabelText('Payee'), 'Someone');
    await choose({ user, container: form, label: 'Category', option: 'Transfer: Savings' });
    expect(within(form).getByLabelText('Payee')).toHaveValue('Transfer');
    expect(within(form).getByLabelText('Payee')).toBeDisabled();
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/bulk')[1]?.body).toEqual({
        ids: ['t3'],
        categoryId: 'transfer',
        transferAccountId: 'acc-2',
      });
    });

    await user.click(await screen.findByLabelText('Choose Cafe'));
    await user.click(within(screen.getByRole('toolbar', { name: 'Chosen transactions' })).getByRole('button', { name: /Edit/ }));
    await screen.findByRole('form', { name: 'Edit transactions' });
    await user.click(within(screen.getByRole('dialog', { name: 'Edit 1 transaction' })).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Edit transactions' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('toolbar', { name: 'Chosen transactions' })).toBeInTheDocument();
    expect(api.sent('POST', '/api/transactions/bulk')).toHaveLength(2);
  });

  it('brings the pots into line afterwards, as changing one does', async () => {
    setup();
    const { user } = renderApp('/transactions?accountId=all');
    await user.click(await screen.findByLabelText('Choose Cafe'));
    await user.click(within(screen.getByRole('toolbar', { name: 'Chosen transactions' })).getByRole('button', { name: /Edit/ }));
    const form = await screen.findByRole('form', { name: 'Edit transactions' });
    await choose({ user, container: form, label: 'Category', option: 'Rent' });
    const delays: unknown[] = [];
    const startTimer = globalThis.setTimeout;
    vi.stubGlobal('setTimeout', (...timer: Parameters<typeof setTimeout>) => {
      delays.push(timer[1]);
      return startTimer(...timer);
    });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(delays).toContain(POT_SYNC_DELAY_MS);
    });
  });

  it('chooses every row between two with Shift, and keeps them when you cancel', async () => {
    setup();
    const { user } = renderApp('/transactions?accountId=all');
    await user.click(await screen.findByLabelText('Choose Landlord'));
    await user.keyboard('{Shift>}');
    await user.click(screen.getByLabelText('Choose Cafe'));
    await user.keyboard('{/Shift}');
    expect(screen.getByLabelText('Choose Shop')).toBeChecked();
    await user.click(within(screen.getByRole('toolbar', { name: 'Chosen transactions' })).getByRole('button', { name: /Edit/ }));
    const form = await screen.findByRole('form', { name: 'Edit transactions' });
    await user.click(within(form).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Edit transactions' })).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText('Choose Shop')).toBeChecked();
  });

  it('chooses every row shown, and none again', async () => {
    setup();
    const { user } = renderApp('/transactions?accountId=all');
    await screen.findByTestId('transaction-Landlord');
    await user.click(screen.getByLabelText('Choose all shown'));
    expect(screen.getByRole('toolbar', { name: 'Chosen transactions' })).toHaveTextContent('3 chosen');
    expect(screen.getByLabelText('Choose Cafe')).toBeChecked();
    await user.click(screen.getByLabelText('Choose Cafe'));
    expect(screen.getByRole('toolbar', { name: 'Chosen transactions' })).toHaveTextContent('2 chosen');
    await user.click(screen.getByLabelText('Choose all shown'));
    expect(screen.getByRole('toolbar', { name: 'Chosen transactions' })).toHaveTextContent('3 chosen');
    await user.click(screen.getByLabelText('Choose all shown'));
    expect(screen.queryByRole('toolbar', { name: 'Chosen transactions' })).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('Choose Shop'));
    await user.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByRole('toolbar', { name: 'Chosen transactions' })).not.toBeInTheDocument();
  });

  it('deletes those chosen, warning about ones from the bank, and says which it couldn’t', async () => {
    const api = setup();
    const { user } = renderApp('/transactions?accountId=all');
    await screen.findByTestId('transaction-Landlord');
    await user.click(screen.getByLabelText('Choose Landlord'));
    await user.click(screen.getByLabelText('Choose Shop'));
    await user.click(within(screen.getByRole('toolbar', { name: 'Chosen transactions' })).getByRole('button', { name: /Delete/ }));
    expect(await screen.findByText('Delete 2 transactions?')).toBeInTheDocument();
    expect(screen.getByText(/1 came from the bank, and won’t be imported again/)).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog', { name: /^Delete/ })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/bulk-delete')[0]?.body).toEqual({ ids: ['t1', 't2'] });
    });
    expect(await screen.findByText('Deleted 1 transaction; left 1 as they were: Transaction t2 not found')).toBeInTheDocument();
  });

  it('leaves out those in a linked account, and offers no way to delete only those', async () => {
    const linked = { status: 'linked', lastSyncedAt: null, accessExpiresAt: null };
    const cafe = tx({ id: 't3', payee: 'Cafe', extra: { accountId: 'monzo' } });
    const api = setup({
      'GET /api/accounts': [account(), account({ id: 'monzo', name: 'Monzo', bank: linked })],
      'GET /api/transactions': page([...transactions.slice(0, 2), cafe]),
      'POST /api/transactions/bulk-delete': { changed: 1, skipped: [] },
    });
    const { user } = renderApp('/transactions?accountId=all');
    await user.click(await screen.findByLabelText('Choose Cafe'));
    const chosen = within(await screen.findByRole('toolbar', { name: 'Chosen transactions' }));
    expect(chosen.getByRole('button', { name: /Edit/ })).toBeInTheDocument();
    expect(chosen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Choose Shop'));
    await user.click(chosen.getByRole('button', { name: /Delete/ }));
    expect(await screen.findByText('Delete 1 transaction?')).toBeInTheDocument();
    expect(screen.getByText(/^1 transaction will stay, being in an account linked to the bank\./)).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog', { name: /^Delete/ })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/bulk-delete')[0]?.body).toEqual({ ids: ['t2'] });
    });
  });

  it('warns about nothing from the bank when none are, and says when it fails', async () => {
    setup({ 'POST /api/transactions/bulk-delete': { status: 500, body: { error: 'Database gone' } } });
    const { user } = renderApp('/transactions?accountId=all');
    await screen.findByTestId('transaction-Shop');
    await user.click(screen.getByLabelText('Choose Shop'));
    await user.click(within(screen.getByRole('toolbar', { name: 'Chosen transactions' })).getByRole('button', { name: /Delete/ }));
    expect(await screen.findByText('Delete 1 transaction?')).toBeInTheDocument();
    expect(screen.queryByText(/came from the bank/)).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog', { name: /^Delete/ })).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Database gone')).toBeInTheDocument();
    expect(screen.getByRole('toolbar', { name: 'Chosen transactions' })).toBeInTheDocument();
  });
});
