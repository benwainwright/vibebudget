import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { browser } from '../src/pages/LinkBankPage.tsx';
import { account, closeDialog, mockApi, renderApp } from './harness.tsx';

const linked = account({
  id: 'acc-bank',
  name: 'Mock Bank Current',
  balance: -2500,
  bank: {
    provider: 'enablebanking',
    status: 'linked',
    institutionId: 'MOCK',
    institutionName: 'Mock Bank',
    lastSyncedAt: '2026-12-14T12:00:00.000Z',
    accessExpiresAt: null,
  },
});
const neverSynced = account({
  id: 'acc-new',
  name: 'New Saver',
  type: 'savings',
  bank: {
    provider: 'enablebanking',
    status: 'linked',
    institutionId: 'MOCK',
    institutionName: 'Mock Bank',
    lastSyncedAt: null,
    accessExpiresAt: null,
  },
});
const tracking = account({ id: 'acc-pension', name: 'Pension', onBudget: false, closed: true, type: 'cash' });

const monzo = (status: 'linked' | 'expired', name = 'Monzo Current Account ••1234', institutionName = 'Monzo') =>
  account({
    id: `acc-${name}`,
    name,
    bank: {
      provider: 'monzo',
      status,
      institutionId: 'monzo',
      institutionName,
      lastSyncedAt: '2026-12-14T12:00:00.000Z',
      accessExpiresAt: '2027-03-14T12:00:00.000Z',
    },
  });

describe('AccountsPage', () => {
  it('shows when each bank link needs renewing', async () => {
    mockApi({ 'GET /api/accounts': [monzo('linked')], 'GET /api/bank/status': { enabled: true, providers: ['monzo'] } });
    renderApp('/accounts');
    expect(await screen.findByText('Reconnect by 14 Mar 2027')).toBeInTheDocument();
    expect(screen.queryByText('Reconnect needed')).not.toBeInTheDocument();
  });

  it('shows whether Monzo is sending payments as they happen, and checks on request', async () => {
    const id = 'acc-Monzo Current Account ••1234';
    const status = {
      accountId: id,
      checkedAt: '2026-12-14T12:00:00.000Z',
      address: 'https://budget.test/api/webhooks/monzo/…',
      error: null,
      lastMessage: { at: '2026-12-14T12:30:00.000Z', outcome: 'Recorded as pending', amount: -2600 },
    };
    const api = mockApi({
      'GET /api/accounts': [monzo('linked')],
      'GET /api/bank/status': { enabled: true, providers: ['monzo'] },
      'GET /api/bank/webhooks': [status],
      'POST /api/bank/webhooks/check': [{ ...status, checkedAt: null, address: null, error: 'Monzo is down', lastMessage: null }],
    });
    const { user } = renderApp('/accounts');
    const [line] = await screen.findAllByTestId(`webhook-${id}`);
    expect(within(line as HTMLElement).getByText(/^Live updates to budget\.test, checked 14 Dec/)).toBeInTheDocument();
    expect(within(line as HTMLElement).getByText(/^Last from the bank 14 Dec.*: Recorded as pending, -£26\.00$/)).toBeInTheDocument();
    await user.click(within(line as HTMLElement).getByRole('button', { name: 'Check live updates' }));
    expect((await screen.findAllByText('Live updates failing: Monzo is down'))[0]).toBeInTheDocument();
    expect(screen.getAllByText('Nothing from the bank yet')[0]).toBeInTheDocument();
    expect(api.sent('POST', '/api/bank/webhooks/check')).toHaveLength(1);
  });

  it('says when live updates aren’t set up, and reports a failed check', async () => {
    const id = 'acc-Monzo Current Account ••1234';
    mockApi({
      'GET /api/accounts': [monzo('linked')],
      'GET /api/bank/status': { enabled: true, providers: ['monzo'] },
      'GET /api/bank/webhooks': [
        {
          accountId: id,
          checkedAt: null,
          address: null,
          error: null,
          lastMessage: { at: '2026-12-14T12:30:00.000Z', outcome: 'Left out: details missing', amount: null },
        },
      ],
      'POST /api/bank/webhooks/check': { status: 502, body: { error: 'Monzo is down' } },
    });
    const { user } = renderApp('/accounts');
    const [line] = await screen.findAllByTestId(`webhook-${id}`);
    expect(within(line as HTMLElement).getByText('Live updates not set up')).toBeInTheDocument();
    expect(within(line as HTMLElement).getByText(/: Left out: details missing$/)).toBeInTheDocument();
    await user.click(within(line as HTMLElement).getByRole('button', { name: 'Check live updates' }));
    expect(await screen.findByText('Monzo is down')).toBeInTheDocument();
  });

  it('reconnects a bank that stopped sharing data', async () => {
    const go = vi.spyOn(browser, 'go').mockImplementation(() => undefined);
    const api = mockApi({
      'GET /api/accounts': [monzo('expired')],
      'GET /api/bank/status': { enabled: true, providers: ['monzo'] },
      'POST /api/bank/links': { status: 201, body: { link: 'https://auth.monzo.test/?state=x' } },
    });
    const { user } = renderApp('/accounts');
    expect(await screen.findByText(/Monzo stopped sharing data, so it isn’t syncing/)).toBeInTheDocument();
    expect(screen.getByText('Reconnect needed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sync' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reconnect' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('https://auth.monzo.test/?state=x'));
    expect(api.sent('POST', '/api/bank/links')[0]?.body).toEqual({
      institutionId: 'monzo',
      redirectOrigin: window.location.origin,
      provider: 'monzo',
    });
  });

  it('names every bank that needs reconnecting, and reports reconnect errors', async () => {
    mockApi({
      'GET /api/accounts': [monzo('expired'), monzo('expired', 'Joint', 'Monzo'), monzo('expired', 'Other', 'Mock Bank')],
      'GET /api/bank/status': { enabled: true, providers: ['monzo'] },
      'POST /api/bank/links': { status: 502, body: { error: 'Monzo is down' } },
    });
    const { user } = renderApp('/accounts');
    expect(await screen.findByText(/Monzo and Mock Bank stopped sharing data, so they aren’t syncing/)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Reconnect' })[0] as HTMLElement);
    expect(await screen.findByText('Monzo is down')).toBeInTheDocument();
  });

  it('lists accounts with their bank, balance and status', async () => {
    mockApi({
      'GET /api/accounts': [linked, neverSynced, tracking],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
    });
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
      'POST /api/accounts/acc-bank/sync': () =>
        imported === 1
          ? {
              accountId: 'acc-bank',
              imported: imported--,
              income: 1,
              autoBudget: { assigned: 1000, left: 0, pots: { live: false, plan: null, made: [] } },
            }
          : { accountId: 'acc-bank', imported: imported-- },
    });
    const { user } = renderApp('/accounts');
    const row = await screen.findByTestId('account-Mock Bank Current');
    await user.click(within(row).getByRole('button', { name: 'Sync' }));
    expect(await screen.findByText('Imported 2 new transactions')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Sync' }));
    expect(await screen.findByText('Imported 1 new transaction')).toBeInTheDocument();
    // New income set auto budget off.
    expect(await screen.findByText('Auto budget assigned £10.00')).toBeInTheDocument();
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
    expect(within(screen.getByTestId('account-New Saver')).getByRole('button', { name: 'Sync' })).not.toHaveAttribute('data-loading');
    finish({ accountId: 'acc-bank', imported: 0 });
    expect(await screen.findByText('Imported 0 new transactions')).toBeInTheDocument();
  });

  it('keeps a sync going while you visit other pages', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockApi({
      'GET /api/accounts': [linked],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'GET /api/transactions': { items: [], nextCursor: null },
      'GET /api/categories': [],
      'POST /api/accounts/acc-bank/sync': () => new Promise((resolve) => (finish = resolve)),
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'Sync' }));
    await user.click(screen.getByRole('link', { name: 'Transactions' }));
    await user.click(screen.getByRole('link', { name: 'Accounts' }));
    const row = await screen.findByTestId('account-Mock Bank Current');
    expect(within(row).getByRole('button', { name: 'Sync' })).toHaveAttribute('data-loading', 'true');
    await user.click(screen.getByRole('link', { name: 'Transactions' }));
    finish({ accountId: 'acc-bank', imported: 3 });
    expect(await screen.findByText('Imported 3 new transactions')).toBeInTheDocument();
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

  it('adds cash on hand, and hides accounts from the sidebar', async () => {
    let saved = [account(), account({ id: 'acc-2', name: 'Old savings', hidden: true })];
    const api = mockApi({
      'GET /api/accounts': () => saved,
      'GET /api/bank/status': { enabled: false, providers: [] },
      'POST /api/accounts': { status: 201, body: account({ id: 'cash', name: 'Cash', type: 'cash' }) },
      'PATCH /api/accounts/acc-1': ({ body }: { body: { hidden: boolean } }) => {
        saved = saved.map((item) => (item.id === 'acc-1' ? { ...item, ...body } : item));
        return saved[0];
      },
    });
    const { user } = renderApp('/accounts');
    // The sidebar's links show the balance too, unlike the table's.
    const inSidebar = (name: string) => screen.queryByRole('link', { name: new RegExp(`^${name}.*£`) });
    await waitFor(() => expect(inSidebar('Current')).toBeInTheDocument());
    expect(inSidebar('Old savings')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('account-Old savings')).getByText('Hidden')).toBeInTheDocument();

    await user.click(within(screen.getByTestId('account-Current')).getByRole('button', { name: 'More for Current' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Hide from sidebar' }));
    await waitFor(() => expect(inSidebar('Current')).not.toBeInTheDocument());
    expect(api.sent('PATCH', '/api/accounts/acc-1')[0]?.body).toEqual({ hidden: true });
    await user.click(within(screen.getByTestId('account-Current')).getByRole('button', { name: 'More for Current' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Show in sidebar' }));
    await waitFor(() => expect(inSidebar('Current')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Add cash' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add cash on hand' });
    expect(within(dialog).getByLabelText(/Account name/)).toHaveValue('Cash');
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }));
    await waitFor(() =>
      expect(api.sent('POST', '/api/accounts')[0]?.body).toEqual({ name: 'Cash', type: 'cash', startingBalance: 0, onBudget: true }),
    );
  });

  it('shows a new account straight away, and takes it back if saving fails', async () => {
    let refuse = () => undefined as void;
    mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'POST /api/accounts': () => new Promise((resolve) => (refuse = () => resolve({ status: 400, body: { error: 'Bad name' } }))),
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'Add account' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Account name/), 'X');
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }));
    expect(await screen.findByTestId('account-X')).toBeInTheDocument();
    refuse();
    expect(await screen.findByText('Bad name')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('account-X')).not.toBeInTheDocument());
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

describe('unlinking and deleting accounts', () => {
  it('unlinks or deletes an account once confirmed', async () => {
    let saved = [linked, tracking];
    const api = mockApi({
      'GET /api/accounts': () => saved,
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'POST /api/accounts/acc-bank/unlink': () => {
        saved = saved.map((item) => (item.id === 'acc-bank' ? { ...item, bank: null } : item));
        return saved[0];
      },
      'DELETE /api/accounts/acc-pension': () => {
        saved = saved.filter((item) => item.id !== 'acc-pension');
        return { ok: true };
      },
    });
    const { user } = renderApp('/accounts');
    const row = await screen.findByTestId('account-Mock Bank Current');

    // Closing or cancelling changes nothing.
    await user.click(within(row).getByRole('button', { name: 'More for Mock Bank Current' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Unlink from Mock Bank' }));
    await screen.findByRole('dialog', { name: 'Unlink Mock Bank Current?' });
    await closeDialog(user);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Unlink Mock Bank Current?' })).not.toBeInTheDocument());
    await user.click(within(row).getByRole('button', { name: 'More for Mock Bank Current' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Unlink from Mock Bank' }));
    let dialog = await screen.findByRole('dialog', { name: 'Unlink Mock Bank Current?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.sent('POST', '/api/accounts/acc-bank/unlink')).toHaveLength(0);

    await user.click(within(row).getByRole('button', { name: 'More for Mock Bank Current' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Unlink from Mock Bank' }));
    dialog = await screen.findByRole('dialog', { name: 'Unlink Mock Bank Current?' });
    expect(dialog).toHaveTextContent('The account and its transactions stay');
    await user.click(within(dialog).getByRole('button', { name: 'Unlink' }));
    await waitFor(() => expect(within(row).getByText('Manual')).toBeInTheDocument());
    expect(api.sent('POST', '/api/accounts/acc-bank/unlink')).toHaveLength(1);

    // A manual account can only be deleted.
    const pension = screen.getByTestId('account-Pension');
    await user.click(within(pension).getByRole('button', { name: 'More for Pension' }));
    expect(screen.queryByRole('menuitem', { name: /Unlink/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('menuitem', { name: 'Delete account' }));
    dialog = await screen.findByRole('dialog', { name: 'Delete Pension?' });
    expect(dialog).toHaveTextContent('can’t be undone');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByTestId('account-Pension')).not.toBeInTheDocument());
    expect(api.sent('DELETE', '/api/accounts/acc-pension')).toHaveLength(1);
  }, 20_000);
});
