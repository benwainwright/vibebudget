import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { account, mockApi, renderApp } from './harness.tsx';

const linked = account({
  id: 'acc-bank',
  name: 'Mock Bank Current',
  balance: -2500,
  bank: { institutionId: 'MOCK', institutionName: 'Mock Bank', lastSyncedAt: '2026-12-14T12:00:00.000Z', accessExpiresAt: null },
});
const neverSynced = account({
  id: 'acc-new',
  name: 'New Saver',
  type: 'savings',
  bank: { institutionId: 'MOCK', institutionName: 'Mock Bank', lastSyncedAt: null, accessExpiresAt: null },
});
const tracking = account({ id: 'acc-pension', name: 'Pension', onBudget: false, closed: true, type: 'cash' });

describe('AccountsPage', () => {
  it('lists accounts with their bank, balance and status', async () => {
    mockApi({ 'GET /api/accounts': [linked, neverSynced, tracking], 'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] } });
    renderApp('/accounts');
    const bankRow = await screen.findByTestId('account-Mock Bank Current');
    expect(within(bankRow).getByText('-£25.00')).toBeInTheDocument();
    expect(within(bankRow).getByText(/^Synced /)).toBeInTheDocument();
    expect(within(screen.getByTestId('account-New Saver')).getByText('Not synced yet')).toBeInTheDocument();
    const pension = screen.getByTestId('account-Pension');
    expect(within(pension).getByText('Manual')).toBeInTheDocument();
    expect(within(pension).getByText('Tracking')).toBeInTheDocument();
    expect(within(pension).getByText('Closed')).toBeInTheDocument();
    expect(within(pension).queryByRole('button', { name: 'Sync' })).not.toBeInTheDocument();
  });

  it('syncs a linked account', async () => {
    let imported = 2;
    const api = mockApi({
      'GET /api/accounts': [linked, neverSynced],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'POST /api/accounts/acc-bank/sync': () => ({ accountId: 'acc-bank', imported: imported-- }),
    });
    const { user } = renderApp('/accounts');
    const row = await screen.findByTestId('account-Mock Bank Current');
    await user.click(within(row).getByRole('button', { name: 'Sync' }));
    expect(await screen.findByText('Imported 2 new transactions')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Sync' }));
    expect(await screen.findByText('Imported 1 new transaction')).toBeInTheDocument();
    expect(api.sent('POST', '/api/accounts/acc-bank/sync')).toHaveLength(2);
  });

  it('shows which account is syncing', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockApi({
      'GET /api/accounts': [linked, neverSynced],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'POST /api/accounts/acc-bank/sync': () => new Promise((resolve) => (finish = resolve)),
    });
    const { user } = renderApp('/accounts');
    const row = await screen.findByTestId('account-Mock Bank Current');
    await user.click(within(row).getByRole('button', { name: 'Sync' }));
    await waitFor(() => expect(within(row).getByRole('button', { name: 'Sync' })).toHaveAttribute('data-loading', 'true'));
    expect(within(screen.getByTestId('account-New Saver')).getByRole('button', { name: 'Sync' })).not.toHaveAttribute(
      'data-loading',
    );
    finish({ accountId: 'acc-bank', imported: 0 });
    expect(await screen.findByText('Imported 0 new transactions')).toBeInTheDocument();
  });

  it('reports sync failures', async () => {
    mockApi({
      'GET /api/accounts': [linked],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'POST /api/accounts/acc-bank/sync': { status: 502, body: { error: 'Rate limited' } },
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'Sync' }));
    expect(await screen.findByText('Rate limited')).toBeInTheDocument();
  });

  it('adds a manual account', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': { enabled: false, providers: [] },
      'POST /api/accounts': { status: 201, body: account() },
    });
    const { user } = renderApp('/accounts');
    expect(await screen.findByText(/No accounts yet/)).toBeInTheDocument();
    expect(await screen.findByText(/Bank syncing is off/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Link bank account' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Add account' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Account name/), 'Wallet');
    await user.click(within(dialog).getByLabelText('Type', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Cash' }));
    const balance = within(dialog).getByLabelText(/Current balance/);
    await user.clear(balance);
    await user.type(balance, 'abc');
    await user.click(within(dialog).getByLabelText(/Include in budget/));
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }));
    expect(await screen.findByText(/Enter the balance as a number/)).toBeInTheDocument();
    expect(api.sent('POST', '/api/accounts')).toHaveLength(0);

    await user.clear(balance);
    await user.type(balance, '42.10');
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.sent('POST', '/api/accounts')[0]?.body).toEqual({
      name: 'Wallet',
      type: 'cash',
      startingBalance: 4210,
      onBudget: false,
    });
  });

  it('keeps the form open when adding fails', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'POST /api/accounts': { status: 400, body: { error: 'Bad name' } },
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'Add account' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Account name/), 'X');
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }));
    expect(await screen.findByText('Bad name')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('opens the bank linking page, and shows load errors', async () => {
    mockApi({
      'GET /api/accounts': { status: 500, body: { error: 'Broken' } },
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'GET /api/bank/institutions': [],
    });
    const { user } = renderApp('/accounts');
    expect(await screen.findAllByText('Broken')).not.toHaveLength(0);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Link bank account' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Link bank account' }));
    expect(await screen.findByRole('heading', { name: 'Link a bank account' })).toBeInTheDocument();
  });
});
