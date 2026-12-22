import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, conditionsToQuery, type Condition } from '@budget/core';
import { webhookSecret } from '../src/auth.ts';
import { NOW, createTestApp } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

const SITE = 'https://budget.test';
const hookPath = `/api/webhooks/monzo/${webhookSecret('auth-secret')}`;

describe('Monzo webhooks', () => {
  let m: TestApp;
  let token: string;
  let logs: string[];
  beforeEach(async () => {
    logs = [];
    vi.spyOn(console, 'info').mockImplementation((line: string) => void logs.push(line));
    m = await createTestApp({ providers: ['monzo'], cronSecret: 'cron' });
    const login = await m.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    token = ((await login.json()) as { token: string }).token;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await m.close();
  });

  /** Links Monzo from the app at `site`, approving access in the (mock) Monzo app. */
  async function link(site = SITE) {
    const started = await m.call('POST', '/bank/links', { institutionId: 'monzo', redirectOrigin: site });
    const url = new URL(started.body.link);
    const callback = new URL((await m.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const complete = () =>
      m.app.request(`${site}/api/bank/links/${reference}/complete`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ code: callback.searchParams.get('code') }),
      });
    expect((await complete()).status).toBe(409);
    const completed = await complete();
    expect(completed.status).toBe(200);
    return ((await completed.json()) as { accountIds: string[] }).accountIds[0] as string;
  }

  /** Where the mock Monzo would send webhooks. */
  const registered = async () =>
    ((await (await m.monzoMock.request('/mock/webhooks')).json()) as { webhooks: { url: string }[] }).webhooks.map((hook) => hook.url);

  const cron = (site: string, headers: Record<string, string> = {}) =>
    m.app.request(`${site}/api/cron/sync`, { headers: { authorization: 'Bearer cron', ...headers } });
  const send = (body: unknown, path = hookPath) =>
    m.app.request(`${SITE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('registers a webhook when Monzo is linked, and keeps it at the app’s address every day', async () => {
    const accountId = await link();
    expect(await registered()).toEqual([`${SITE}${hookPath}`]);

    // Monzo can't reach an app on localhost or plain http, so nothing changes from there.
    for (const site of ['http://budget.test', 'https://localhost:5173', 'https://127.0.0.1']) {
      expect(((await (await cron(site)).json()) as { webhooks: unknown[] }).webhooks).toEqual([]);
    }
    expect(await registered()).toEqual([`${SITE}${hookPath}`]);

    // The daily sync moves it if the app's address changes.
    const moved = (await (await cron('https://moved.test')).json()) as { webhooks: unknown[] };
    expect(moved.webhooks).toEqual([{ accountId, found: [`${SITE}${hookPath}`], removed: [`${SITE}${hookPath}`], added: true }]);
    expect(await registered()).toEqual([`https://moved.test${hookPath}`]);

    // Behind a proxy such as Vercel's the app is reached over http, and the proxy says it came in over https.
    await cron('http://proxied.test', { 'x-forwarded-proto': 'https, http' });
    expect(await registered()).toEqual([`https://proxied.test${hookPath}`]);
    // A proxy saying something else is ignored.
    await cron('https://proxied.test', { 'x-forwarded-proto': 'gopher' });
    expect(await registered()).toEqual([`https://proxied.test${hookPath}`]);

    // Each step is logged, with the secret part of the address hidden.
    expect(logs).toContain(
      `[webhook] Webhook checked (bank linked) {"account":"${accountId}","url":"${SITE}/api/webhooks/monzo/…","alreadyThere":[],"removed":[],"added":true}`,
    );
    expect(logs).toContain(
      '[webhook] Not registering webhooks (daily sync): Monzo can only reach a public https address {"address":"http://budget.test"}',
    );
    expect(logs.join('\n')).not.toContain(webhookSecret('auth-secret'));
  });

  it('keeps the webhook at the app’s lasting address, whichever address the sync came in at', async () => {
    await m.close();
    m = await createTestApp({ providers: ['monzo'], cronSecret: 'cron', publicUrl: 'https://lasting.test' });
    await link('https://deployment-1.test');
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    // A deployment's own address, as Vercel's cron uses, doesn't move it.
    await cron('https://deployment-2.test');
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    // Syncing everything checks it too, without waiting for the daily sync.
    expect((await m.call('POST', '/bank/sync')).status).toBe(200);
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Webhook checked \(sync\)/));
  });

  it('records a transaction from what Monzo sends, pending until it settles, without asking Monzo', async () => {
    const accountId = await link();
    const pending = async () =>
      (await m.call('GET', `/pending?accountId=${accountId}`)).body as {
        importId: string;
        payee: string;
        amount: number;
        categoryId: string | null;
        transferAccountId: string | null;
      }[];
    const ledger = async () =>
      (
        (await m.call('GET', `/transactions?accountId=${accountId}`)).body.items as {
          payee: string;
          amount: number;
          categoryId: string | null;
        }[]
      ).filter((item) => item.payee === 'Londis');
    const group = (await m.call('POST', '/groups', { name: 'Everyday' })).body;
    const snacks = (await m.call('POST', '/categories', { groupId: group.id, name: 'Snacks' })).body.id as string;
    const treats = (await m.call('POST', '/categories', { groupId: group.id, name: 'Treats' })).body.id as string;
    await m.call('POST', '/rules', {
      name: 'Londis',
      query: q([{ type: 'text', field: 'payee', operator: 'contains', value: 'londis' }]),
      categoryId: snacks,
    });
    const fetches = vi.spyOn(m.bank, 'syncAccount');
    const londis = {
      account_id: 'acc_mock_monzo',
      id: 'tx_londis',
      amount: -129,
      created: '2026-12-14T17:13:00Z',
      description: 'LONDIS 1234',
      merchant: { name: 'Londis' },
      settled: '',
    };
    const event = (type: string, data: Record<string, unknown> = {}) => send({ type, data: { ...londis, ...data } });

    // Not from Monzo: refused.
    expect((await send({ type: 'transaction.created', data: londis }, '/api/webhooks/monzo/wrong')).status).toBe(403);

    expect((await event('transaction.created', {})).status).toBe(200);
    expect((await pending()).find((row) => row.importId === 'tx_londis')).toMatchObject({
      payee: 'Londis',
      amount: -129,
      categoryId: snacks,
    });
    expect(logs).toContain(
      `[webhook] Recorded as pending {"account":"${accountId}","monzoAccount":"acc_mock_monzo","transaction":"tx_londis","amount":-129,"settled":false,"imported":0}`,
    );
    // Changes while pending update it, keeping a category you chose.
    await m.call('PUT', `/pending/${accountId}/tx_londis`, { categoryId: treats, transferAccountId: null });
    await event('transaction.updated', { amount: -150 });
    expect((await pending()).find((row) => row.importId === 'tx_londis')).toMatchObject({ amount: -150, categoryId: treats });

    // It settles: into the ledger with that category, and out of pending. Again, nothing more.
    expect(await (await event('transaction.updated', { amount: -150, settled: '2026-12-15T09:00:00Z' })).json()).toEqual({ imported: 1 });
    expect(await (await event('transaction.updated', { amount: -150, settled: '2026-12-15T09:00:00Z' })).json()).toEqual({ imported: 0 });
    expect(await ledger()).toEqual([expect.objectContaining({ amount: -150, categoryId: treats })]);
    expect((await pending()).map((row) => row.importId)).not.toContain('tx_londis');
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Recorded in the ledger .*"transaction":"tx_londis".*"imported":1/));
    // Monzo was never asked.
    expect(fetches).not.toHaveBeenCalled();

    // One a rule makes a transfer keeps the account it goes to.
    await m.repository.savePending(accountId, {
      importId: 'tx_move',
      date: '2026-12-14',
      amount: -500,
      payee: 'Savings',
      memo: '',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: accountId,
    });
    expect((await pending()).find((row) => row.importId === 'tx_move')).toMatchObject({ transferAccountId: accountId });
    await m.repository.savePending(accountId, { importId: 'tx_bare', date: '2026-12-14', amount: -100, payee: 'Shop', memo: '' });
    expect((await pending()).find((row) => row.importId === 'tx_bare')).toMatchObject({ categoryId: null, transferAccountId: null });
  });

  it('counts money coming in as income, for auto budget', async () => {
    const accountId = await link();
    await m.call('POST', '/rules', {
      name: 'Bonus',
      query: q([{ type: 'text', field: 'payee', operator: 'contains', value: 'bonus' }]),
      categoryId: INCOME_CATEGORY_ID,
    });
    const recorded = vi.spyOn(m.bank, 'recordFromBank');
    const settled = (id: string, description: string) =>
      send({
        type: 'transaction.created',
        data: {
          account_id: 'acc_mock_monzo',
          id,
          amount: 10000,
          created: '2026-12-14T09:00:00Z',
          description,
          settled: '2026-12-14T09:00:00Z',
        },
      });
    await settled('tx_gift', 'GIFT');
    await settled('tx_bonus', 'BONUS');
    expect(await Promise.all(recorded.mock.results.map((result) => result.value))).toEqual([
      { accountId, imported: 1 },
      { accountId, imported: 1, income: [{ date: '2026-12-14', payee: 'BONUS', amount: 10000 }] },
    ]);
  });

  it('records money moved to or from a pot as a transfer to or from its account', async () => {
    const accountId = await link();
    const accounts = async () => (await m.call('GET', '/accounts')).body as { id: string; name: string; balance: number }[];
    const holiday = (await accounts()).find((account) => account.name === 'Holiday') as { id: string; balance: number };
    const move = {
      account_id: 'acc_mock_monzo',
      id: 'tx_move',
      amount: -2000,
      created: '2026-12-14T10:00:00Z',
      settled: '2026-12-14T10:00:00Z',
    };
    const pot = (potId: string) => ({ description: potId, scheme: 'uk_retail_pot', metadata: { pot_id: potId } });
    expect(await (await send({ type: 'transaction.created', data: { ...move, ...pot('pot_mock_holiday') } })).json()).toEqual({
      imported: 1,
    });
    expect((await accounts()).find((account) => account.id === holiday.id)?.balance).toBe(holiday.balance + 2000);
    const [side] = (await m.call('GET', `/transactions?accountId=${accountId}`)).body.items;
    expect(side).toMatchObject({ payee: 'Holiday', amount: -2000, categoryId: TRANSFER_CATEGORY_ID, transferAccountId: holiday.id });

    // A move out of the pot that hasn't settled waits, as a pending payment does.
    const pending = { ...move, id: 'tx_waiting', amount: 1500, settled: '', ...pot('pot_mock_holiday') };
    expect(await (await send({ type: 'transaction.created', data: pending })).json()).toEqual({ imported: 0 });
    expect((await accounts()).find((account) => account.id === holiday.id)?.balance).toBe(holiday.balance + 2000);

    // A pot the app doesn't have an account for yet waits for the hourly sync.
    expect(await (await send({ type: 'transaction.created', data: { ...move, id: 'tx_new', ...pot('pot_new') } })).json()).toEqual({
      ignored: true,
    });
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Ignored: money moved to or from a pot the app doesn’t have yet/));
  });

  it('leaves out what it never imports, and what comes without its details', async () => {
    await link();
    const base = {
      account_id: 'acc_mock_monzo',
      id: 'tx_other',
      amount: -100,
      created: '2026-12-14T09:00:00Z',
      description: 'X',
      settled: '',
    };
    for (const data of [{ decline_reason: 'INSUFFICIENT_FUNDS' }, { amount: 0 }]) {
      expect(await (await send({ type: 'transaction.created', data: { ...base, ...data } })).json()).toEqual({ ignored: true });
    }
    expect(logs.filter((line) => line.startsWith('[webhook] Ignored: a transaction the app leaves out'))).toHaveLength(2);
    for (const missing of ['id', 'created', 'description', 'amount']) {
      const data: Record<string, unknown> = { ...base };
      delete data[missing];
      expect(await (await send({ type: 'transaction.created', data })).json()).toEqual({ ignored: true });
    }
    expect(logs.filter((line) => line.startsWith('[webhook] Ignored: the transaction’s details are missing'))).toHaveLength(4);
  });

  it('logs a message it can’t read', async () => {
    const response = await m.app.request(`${SITE}${hookPath}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nope":1}',
    });
    expect(response.status).toBe(400);
    await m.app.request(`${SITE}${hookPath}`, { method: 'POST', body: new TextEncoder().encode('plain') });
    expect(logs).toContain('[webhook] Monzo called the webhook {"contentType":null}');
    expect(logs).toContain('[webhook] Monzo’s message wasn’t in the shape expected {"body":"{\\"nope\\":1}"}');
  });

  it('splits pay that comes early with expenses in it, before auto budget shares out the rest', async () => {
    await link();
    const { id: groupId } = (await m.call('POST', '/groups', { name: 'All' })).body;
    const category = async (name: string) => (await m.call('POST', '/categories', { groupId, name })).body.id as string;
    const [expenses, savings] = [await category('Expenses'), await category('Savings')];
    await m.call('PUT', `/budget/2026-12/categories/${savings}/target`, { amount: 100_000_000 });
    await m.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    const { id } = (
      await m.call('POST', '/recurring', {
        name: 'Salary',
        frequency: 'monthly',
        amount: 300000,
        anchorDate: '2026-12-18',
        categoryId: INCOME_CATEGORY_ID,
        isSalary: true,
        query: 'payee ~ "acme payroll" and amount >= 2700 and amount <= 3300',
      })
    ).body;
    const splits = [
      { categoryId: INCOME_CATEGORY_ID, amount: 300000 },
      { categoryId: expenses, amount: 140000 },
    ];
    expect((await m.call('PUT', `/recurring/${id}/changes/2026-12-18`, { date: '2026-12-14', amount: 440000, splits })).status).toBe(200);
    const before = (await m.call('GET', '/budget/2026-12')).body.readyToAssign;

    const data = {
      account_id: 'acc_mock_monzo',
      id: 'tx_pay',
      amount: 441250,
      created: '2026-12-14T06:00:00Z',
      description: 'ACME PAYROLL',
    };
    await send({ type: 'transaction.created', data: { ...data, settled: '2026-12-14T06:00:00Z' } });
    const [salary] = (await m.call('GET', '/transactions?q=payee ~ "acme payroll"')).body.items;
    expect(salary).toMatchObject({
      categoryId: 'split',
      recurringId: id,
      splits: [{ amount: 301250 }, { categoryId: expenses, amount: 140000 }],
    });
    const budget = (await m.call('GET', '/budget/2026-12')).body;
    const available = Object.fromEntries(
      budget.groups[0].categories.map((line: { name: string; available: number }) => [line.name, line.available]),
    );
    expect(available).toEqual({ Expenses: 140000, Savings: before + 301250 });
    expect(budget.readyToAssign).toBe(0);
  });

  it('ignores other events and unknown accounts, and has Monzo try again when recording fails', async () => {
    await link();
    expect(await (await send({ type: 'balance.updated' })).json()).toEqual({ ignored: true });
    expect(await (await send({ type: 'transaction.created', data: {} })).json()).toEqual({ ignored: true });

    const transaction = { account_id: 'acc_other', id: 'tx_1', amount: -100, created: '2026-12-14T09:00:00Z', description: 'X' };
    expect(await (await send({ type: 'transaction.created', data: transaction })).json()).toEqual({ ignored: true });

    vi.spyOn(m.repository, 'savePending').mockRejectedValueOnce(new Error('Database asleep'));
    const failed = await send({ type: 'transaction.created', data: { ...transaction, account_id: 'acc_mock_monzo' } });
    // Monzo sends it again when it gets an error.
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: 'Database asleep' });

    await m.monzoMock.request('/mock/expire', { method: 'POST' });
    expect(logs).toEqual(
      expect.arrayContaining([
        '[webhook] Ignored: not about a transaction {"type":"balance.updated","account":null}',
        '[webhook] Ignored: no linked account has that Monzo id {"monzoAccount":"acc_other"}',
        '[webhook] Recording failed, so Monzo will try again {"monzoAccount":"acc_mock_monzo","transaction":"tx_1","amount":-100,"settled":false,"error":"Database asleep"}',
      ]),
    );
    const daily = (await (await cron(SITE)).json()) as { webhooks: { error?: string }[] };
    expect(daily.webhooks[0]?.error).toMatch(/re-approve access every 90 days/);
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Couldn’t register the webhook \(daily sync\) .*re-approve access/));

    // The accounts page shows both: the failed check, and the last message and what became of it.
    const [status] = (await m.call('GET', '/bank/webhooks')).body;
    expect(status).toEqual({
      accountId: expect.any(String),
      checkedAt: NOW.toISOString(),
      address: null,
      error: expect.stringMatching(/re-approve access/),
      lastMessage: { at: NOW.toISOString(), outcome: 'Recording failed, so Monzo will send it again', amount: -100 },
    });
  });

  it('shows where Monzo sends news of payments and what it sent last, and checks it on request', async () => {
    const accountId = await link();
    const statuses = async () => (await m.call('GET', '/bank/webhooks')).body;
    expect(await statuses()).toEqual([
      { accountId, checkedAt: NOW.toISOString(), address: `${SITE}/api/webhooks/monzo/…`, error: null, lastMessage: null },
    ]);
    const payment = { account_id: 'acc_mock_monzo', id: 'tx_card', amount: -2600, created: '2026-12-14T09:00:00Z', description: 'BARBER' };
    await send({ type: 'transaction.created', data: payment });
    expect((await statuses())[0].lastMessage).toEqual({ at: NOW.toISOString(), outcome: 'Recorded as pending', amount: -2600 });
    await send({ type: 'transaction.updated', data: { ...payment, settled: '2026-12-14T10:00:00Z' } });
    expect((await statuses())[0].lastMessage.outcome).toBe('Recorded');
    await send({ type: 'transaction.created', data: { ...payment, id: 'tx_check', amount: 0 } });
    expect((await statuses())[0].lastMessage).toMatchObject({ outcome: 'Left out: declined, or a card check', amount: 0 });

    // Checking by hand puts back a webhook Monzo dropped.
    const checked = await m.app.request(`${SITE}/api/bank/webhooks/check`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(((await checked.json()) as { address: string }[])[0]?.address).toBe(`${SITE}/api/webhooks/monzo/…`);
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Webhook checked \(checked by hand\)/));
  });

  it('skips accounts whose bank has no webhooks', async () => {
    await m.repository.createBankLink({
      id: 'gc-link',
      provider: 'gocardless',
      requisitionId: 'req',
      institutionId: 'MOCK_BANK',
      institutionName: 'Mock Bank',
      status: 'linked',
      historyDays: 90,
      accessExpiresAt: '2027-03-14T12:00:00.000Z',
    });
    await m.repository.createLinkedAccount({ name: 'Elsewhere', currency: 'GBP', bankLinkId: 'gc-link', externalId: 'gc-acc' });
    expect(await m.bank.ensureWebhooks(`${SITE}${hookPath}`)).toEqual([]);
    await m.app.request(`${SITE}/api/cron/sync`, { headers: { authorization: 'Bearer cron' } });
    expect(logs).toContain('[webhook] No linked accounts can have webhooks (daily sync)');
  });
});
