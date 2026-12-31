import { INCOME_CATEGORY_ID, compareText } from '@budget/core';
import { beforeEach, describe, expect, it } from 'bun:test';
import { errorIn } from '#test/support/call-api.ts';
import { createTestApp, type TestApp } from '#test/support/test-app.ts';

describe('Monzo', () => {
  let monzoApp: TestApp;

  beforeEach(async () => {
    monzoApp = await createTestApp();
  });

  async function signInAtMonzo(link: string, query = '') {
    const url = new URL(link);
    const response = await monzoApp.monzoMock.request(`${url.pathname}${url.search}${query}`);
    return new URL(response.headers.get('location') as string);
  }

  async function link() {
    const started = await monzoApp.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
    expect(started.status).toBe(201);
    const url = new URL(started.body.link);
    expect(url.origin + url.pathname).toBe('http://monzo.test/auth');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5173/bank/callback');
    const callback = await signInAtMonzo(started.body.link);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');

    const pending = await monzoApp.call('POST', `/bank/links/${reference}/complete`, { code });
    expect(pending).toEqual<unknown>({
      status: 409,
      body: {
        error: 'Open the Monzo app and allow access to your account, then press Continue.',
        code: 'approval_pending',
      },
    });
    expect(await monzoApp.repository.bankLinks.getBankLink(reference)).toHaveProperty('status', 'pending');
    const completed = await monzoApp.call('POST', `/bank/links/${reference}/complete`, { code });
    expect(completed.status).toBe(200);
    return { reference, accountIds: completed.body.accountIds };
  }

  it('says that Monzo is set up', async () => {
    expect(await monzoApp.call.body('GET', '/bank/status')).toEqual({ enabled: true });
  });

  it('links Monzo, imports its history and keeps its tokens encrypted', async () => {
    const { reference, accountIds } = await link();
    expect(accountIds).toHaveLength(1);
    const [account, ...pots] = await monzoApp.call.body('GET', '/accounts');
    expect(account).toMatchObject({
      name: 'Monzo Current Account ••1234',
      balance: 120_440,
      pot: null,
      bank: {
        status: 'linked',
        accessExpiresAt: '2027-03-14T12:00:00.000Z',
      },
    });
    expect(pots.toSorted((first, second) => first.name.localeCompare(second.name))).toEqual<unknown>([
      expect.objectContaining({ name: 'Bills', balance: 0, pot: { accountId: account!.id, potId: 'pot_mock_bills', spentOn: null } }),
      expect.objectContaining({
        name: 'Holiday',
        type: 'savings',
        balance: 10_000,
        bankBalance: 10_000,
        pot: { accountId: account!.id, potId: 'pot_mock_holiday', spentOn: null },
      }),
      expect.objectContaining({ name: 'Later', balance: 0, pot: { accountId: account!.id, potId: 'pot_mock_later', spentOn: null } }),
    ]);
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${account!.id}`);
    const payees = items.map((transaction) => transaction.payee);
    expect(payees.toSorted(compareText)).toEqual([
      'ACME Payroll',
      'Coffee Cart',
      'Grocer & Co',
      'Landlord Ltd',
      'Starting balance',
      'Transfer',
    ]);
    expect(await monzoApp.repository.bankLinks.getBankLink(reference)).toHaveProperty('externalId', 'user_mock');
    const stored = await monzoApp.repository.bankLinks.getBankToken(reference);
    expect(stored).not.toContain('access_');
  });

  it('syncs new transactions, refreshing the access token when it expires', async () => {
    const { accountIds } = await link();
    await monzoApp.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '-7.50', name: 'Cinema', date: '2026-12-15' }),
    });
    monzoApp.setNow(new Date('2026-12-15T19:00:00Z'));
    expect(await monzoApp.call.body('POST', `/accounts/${String(accountIds[0])}/sync`)).toEqual<unknown>({
      accountId: accountIds[0],
      imported: 1,
    });
  });

  it('renews access that Monzo ended early', async () => {
    const { accountIds } = await link();
    await monzoApp.monzoMock.request('/mock/wear-out', { method: 'POST' });
    expect(await monzoApp.call.body('POST', `/accounts/${String(accountIds[0])}/sync`)).toHaveProperty('imported', 0);
  });

  it('counts new money as income once its payee has been, and syncs every account at once', async () => {
    const linked = await link();
    const [accountId] = linked.accountIds;
    const { items } = await monzoApp.call.body('GET', '/transactions');
    const salary = items.find((transaction) => transaction.payee === 'ACME Payroll');
    await monzoApp.call('PATCH', `/transactions/${salary!.id}`, { categoryId: INCOME_CATEGORY_ID });
    await monzoApp.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '100.00', name: 'ACME Payroll', date: '2026-12-14' }),
    });
    monzoApp.setNow(new Date('2026-12-15T06:00:00Z'));
    expect(await monzoApp.call.body('POST', `/accounts/${String(accountId)}/sync`)).toEqual<unknown>({
      accountId,
      imported: 1,
      income: [{ date: '2026-12-14', payee: 'ACME Payroll', amount: 10_000 }],
    });
    expect(await monzoApp.call.body('POST', '/bank/sync')).toHaveProperty('results', [{ accountId, imported: 0 }]);
    const { items: updatedItems } = await monzoApp.call.body('GET', '/transactions');
    const bonus = updatedItems.find((transaction) => transaction.amount === 10_000 && transaction.payee === 'ACME Payroll');
    expect(bonus!.categoryId).toBe(INCOME_CATEGORY_ID);
    expect(await monzoApp.call.body('GET', '/accounts')).toHaveProperty('[0].balance', 130_440);
  });

  it('imports a large history in batches, skipping what it already has', async () => {
    const { accountIds } = await link();
    const history = Array.from({ length: 12_000 }, (_item, index) => ({
      importId: `bulk_${String(index)}`,
      date: '2026-01-01',
      amount: -100,
      payee: `Shop ${String(index)}`,
      memo: '',
    }));
    expect(await monzoApp.repository.imports.importTransactions(accountIds[0] as string, history)).toBe(12_000);
    expect(await monzoApp.repository.imports.importTransactions(accountIds[0] as string, history)).toBe(0);
  });

  it('asks you to reconnect when Monzo stops sharing data, and reconnects the same account', async () => {
    const { accountIds } = await link();
    await monzoApp.monzoMock.request('/mock/expire', { method: 'POST' });
    const failed = await monzoApp.call('POST', `/accounts/${String(accountIds[0])}/sync`);
    expect(failed.status).toBe(409);
    expect(failed.body).toHaveProperty('code', 'reconnect_required');
    expect(await monzoApp.call.body('GET', '/accounts')).toHaveProperty('[0].bank.status', 'expired');
    expect(await monzoApp.call.body('POST', '/bank/sync')).toHaveProperty(
      'results[0].error',
      expect.stringMatching(/re-approve access every 90 days/),
    );

    const again = await link();
    expect(again.accountIds).toEqual(accountIds);
    const [account] = await monzoApp.call.body('GET', '/accounts');
    expect(account!.bank!.status).toBe('linked');
    expect(await monzoApp.call.body('GET', '/transactions')).toHaveProperty('items.length', 7);
  });

  it('stops asking you to reconnect once a sync works again', async () => {
    const { accountIds } = await link();
    const [linked] = await monzoApp.repository.bankLinks.listLinkedAccounts();
    await monzoApp.repository.bankLinks.updateBankLink(linked!.bankLinkId, { status: 'expired' });
    await monzoApp.call.body('POST', `/accounts/${String(accountIds[0])}/sync`);
    expect(await monzoApp.call.body('GET', '/accounts')).toHaveProperty('[0].bank.status', 'linked');
  });

  it('reports a Monzo sign-in the user refused', async () => {
    const started = await monzoApp.call('POST', '/bank/links', { redirectOrigin: 'http://x.test' });
    const callback = await signInAtMonzo(started.body.link, '&deny=1');
    expect(callback.searchParams.get('error')).toBe('access_denied');
    const reference = callback.searchParams.get('state');
    expect(await monzoApp.call.error('POST', `/bank/links/${String(reference)}/complete`, {})).toBe(
      'Monzo didn’t send an authorisation code back.',
    );
    const forged = await monzoApp.call('POST', `/bank/links/${String(reference)}/complete`, { code: 'forged' });
    expect(forged.status).toBe(502);
    expect(errorIn(forged)).toMatch(/Monzo request failed with status 400/);
  });
});
