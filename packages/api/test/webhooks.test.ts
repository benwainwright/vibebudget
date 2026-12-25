import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, conditionsToQuery, type Condition, inTextOrder } from '@budget/core';
import { webhookSecret } from '../src/auth.ts';
import { AutoBudgeter, type AutoBudgetRun } from '../src/auto-budget/index.ts';
import { POT_SYNC_LOCK, PotSync } from '../src/pot-sync/index.ts';
import { NOW, createTestApp, ownersReport } from './helpers.ts';

const queryOf = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

const SITE = 'https://budget.test';
const hookPath = `/api/webhooks/monzo/${webhookSecret('auth-secret')}`;

const pot = (potId: string) => ({ description: potId, scheme: 'uk_retail_pot', metadata: { pot_id: potId } });

describe('Monzo webhooks', () => {
  let monzoApp: TestApp;
  let token: string;
  let logs: string[];
  beforeEach(async () => {
    logs = [];
    vi.spyOn(console, 'info').mockImplementation((line: string) => void logs.push(line));
    monzoApp = await createTestApp({ cronSecret: 'cron' });
    const login = await monzoApp.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    token = ((await login.json()) as { token: string }).token;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await monzoApp.close();
  });

  async function link(site = SITE) {
    const started = await monzoApp.call('POST', '/bank/links', { redirectOrigin: site });
    const url = new URL(started.body.link);
    const callback = new URL((await monzoApp.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const complete = () =>
      monzoApp.app.request(`${site}/api/bank/links/${reference}/complete`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ code: callback.searchParams.get('code') }),
      });
    expect((await complete()).status).toBe(409);
    const completed = await complete();
    expect(completed.status).toBe(200);
    return ((await completed.json()) as { accountIds: string[] }).accountIds[0] as string;
  }

  const registered = async () =>
    ((await (await monzoApp.monzoMock.request('/mock/webhooks')).json()) as { webhooks: { url: string }[] }).webhooks.map(
      (hook) => hook.url,
    );

  const cron = (site: string, headers: Record<string, string> = {}) =>
    monzoApp.app.request(`${site}/api/cron/sync`, { headers: { authorization: 'Bearer cron', ...headers } });
  const send = (body: unknown, path = hookPath) =>
    monzoApp.app.request(`${SITE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('registers a webhook when Monzo is linked, and keeps it at the app’s address every day', async () => {
    const accountId = await link();
    expect(await registered()).toEqual([`${SITE}${hookPath}`]);

    for (const site of ['http://budget.test', 'https://localhost:5173', 'https://127.0.0.1']) {
      expect((await ownersReport<{ webhooks: unknown[] }>(await cron(site))).webhooks).toEqual([]);
    }
    expect(await registered()).toEqual([`${SITE}${hookPath}`]);

    const moved = await ownersReport<{ webhooks: unknown[] }>(await cron('https://moved.test'));
    expect(moved.webhooks).toEqual([{ accountId, found: [`${SITE}${hookPath}`], removed: [`${SITE}${hookPath}`], added: true }]);
    expect(await registered()).toEqual([`https://moved.test${hookPath}`]);

    await cron('http://proxied.test', { 'x-forwarded-proto': 'https, http' });
    expect(await registered()).toEqual([`https://proxied.test${hookPath}`]);
    await cron('https://proxied.test', { 'x-forwarded-proto': 'gopher' });
    expect(await registered()).toEqual([`https://proxied.test${hookPath}`]);

    expect(logs).toContain(
      `[webhook] Webhook checked (bank linked) {"account":"${accountId}","url":"${SITE}/api/webhooks/monzo/…","alreadyThere":[],"removed":[],"added":true}`,
    );
    expect(logs).toContain(
      '[webhook] Not registering webhooks (daily sync): Monzo can only reach a public https address {"address":"http://budget.test"}',
    );
    expect(logs.join('\n')).not.toContain(webhookSecret('auth-secret'));
  });

  it('keeps the webhook at the app’s lasting address, whichever address the sync came in at', async () => {
    await monzoApp.close();
    monzoApp = await createTestApp({ cronSecret: 'cron', publicUrl: 'https://lasting.test' });
    await link('https://deployment-1.test');
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    await cron('https://deployment-2.test');
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    expect((await monzoApp.call('POST', '/bank/sync')).status).toBe(200);
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Webhook checked \(sync\)/));
  });

  it('records a transaction from what Monzo sends, pending until it settles, without asking Monzo', async () => {
    const accountId = await link();
    const pending = async () =>
      (await monzoApp.call('GET', `/pending?accountId=${accountId}`)).body as {
        importId: string;
        payee: string;
        amount: number;
        categoryId: string | null;
        transferAccountId: string | null;
      }[];
    const ledger = async () =>
      (
        (await monzoApp.call('GET', `/transactions?accountId=${accountId}`)).body.items as {
          payee: string;
          amount: number;
          categoryId: string | null;
        }[]
      ).filter((item) => item.payee === 'Londis');
    const group = (await monzoApp.call('POST', '/groups', { name: 'Everyday' })).body;
    const snacks = (await monzoApp.call('POST', '/categories', { groupId: group.id, name: 'Snacks' })).body.id as string;
    const treats = (await monzoApp.call('POST', '/categories', { groupId: group.id, name: 'Treats' })).body.id as string;
    await monzoApp.call('POST', '/rules', {
      name: 'Londis',
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'londis' }]),
      categoryId: snacks,
    });
    const fetches = vi.spyOn(monzoApp.bank, 'syncAccount');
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
    await monzoApp.call('PUT', `/pending/${accountId}/tx_londis`, { categoryId: treats, transferAccountId: null });
    await event('transaction.updated', { amount: -150 });
    expect((await pending()).find((row) => row.importId === 'tx_londis')).toMatchObject({ amount: -150, categoryId: treats });

    expect(await (await event('transaction.updated', { amount: -150, settled: '2026-12-15T09:00:00Z' })).json()).toEqual({ imported: 1 });
    expect(await (await event('transaction.updated', { amount: -150, settled: '2026-12-15T09:00:00Z' })).json()).toEqual({ imported: 0 });
    expect(await ledger()).toEqual([expect.objectContaining({ amount: -150, categoryId: treats })]);
    expect((await pending()).map((row) => row.importId)).not.toContain('tx_londis');
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Recorded in the ledger .*"transaction":"tx_londis".*"imported":1/));
    expect(fetches).not.toHaveBeenCalled();

    await monzoApp.repository.pending.savePending(accountId, {
      importId: 'tx_move',
      date: '2026-12-14',
      amount: -500,
      payee: 'Savings',
      memo: '',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: accountId,
    });
    expect((await pending()).find((row) => row.importId === 'tx_move')).toMatchObject({ transferAccountId: accountId });
    await monzoApp.repository.pending.savePending(accountId, {
      importId: 'tx_bare',
      date: '2026-12-14',
      amount: -100,
      payee: 'Shop',
      memo: '',
    });
    expect((await pending()).find((row) => row.importId === 'tx_bare')).toMatchObject({ categoryId: null, transferAccountId: null });
  });

  const settled = (id: string, description: string) =>
    send({
      type: 'transaction.created',
      data: {
        account_id: 'acc_mock_monzo',
        id,
        amount: 10_000,
        created: '2026-12-14T09:00:00Z',
        description,
        settled: '2026-12-14T09:00:00Z',
      },
    });

  it('counts money coming in as income, for auto budget', async () => {
    const accountId = await link();
    await monzoApp.call('POST', '/rules', {
      name: 'Bonus',
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'bonus' }]),
      categoryId: INCOME_CATEGORY_ID,
    });
    const recorded = vi.spyOn(monzoApp.bank, 'recordFromBank');
    await settled('tx_gift', 'GIFT');
    await settled('tx_bonus', 'BONUS');
    expect(await Promise.all(recorded.mock.results.map((result) => result.value))).toEqual([
      { accountId, imported: 1 },
      { accountId, imported: 1, income: [{ date: '2026-12-14', payee: 'BONUS', amount: 10_000 }] },
    ]);
  });

  it('doesn’t count money going out as income, even from Ready to Assign', async () => {
    const accountId = await link();
    await monzoApp.call('POST', '/rules', { name: 'Tax', query: 'payee ~ hmrc', categoryId: INCOME_CATEGORY_ID });
    const recorded = vi.spyOn(monzoApp.bank, 'recordFromBank');
    await send({
      type: 'transaction.created',
      data: {
        account_id: 'acc_mock_monzo',
        id: 'tx_tax',
        amount: -10_000,
        created: '2026-12-14T09:00:00Z',
        description: 'HMRC',
        settled: '2026-12-14T09:00:00Z',
      },
    });
    expect(await recorded.mock.results[0]?.value).toEqual({ accountId, imported: 1 });
  });

  it('forgets a pending payment that’s then declined or comes to nothing, and one typed in for it waits again', async () => {
    const accountId = await link();
    const hold = { account_id: 'acc_mock_monzo', amount: -3000, created: '2026-12-14T09:00:00Z', description: 'PETROL', settled: '' };
    const pending = async () =>
      ((await monzoApp.call('GET', `/pending?accountId=${accountId}`)).body as { importId: string }[]).map((row) => row.importId);
    for (const [id, change] of [
      ['tx_declined', { decline_reason: 'OTHER' }],
      ['tx_released', { amount: 0 }],
    ] as const) {
      const typed = (
        await monzoApp.call('POST', '/transactions/by-hand', {
          accountId,
          date: '2026-12-14',
          amount: -3000,
          payee: 'Petrol',
          categoryId: null,
        })
      ).body;
      await send({ type: 'transaction.created', data: { ...hold, id } });
      expect(await pending()).toContain(id);
      const waiting = async () => ((await monzoApp.call('GET', '/transactions/awaiting')).body as { id: string }[]).map((row) => row.id);
      expect(await waiting()).toEqual([]);
      await send({ type: 'transaction.updated', data: { ...hold, id, ...change } });
      expect(await pending()).not.toContain(id);
      expect(await waiting()).toEqual([typed.id]);
      await monzoApp.call('DELETE', `/transactions/${String(typed.id)}`);
    }
  });

  it('records money moved to or from a pot as a transfer to or from its account', async () => {
    const accountId = await link();
    const accounts = async () => (await monzoApp.call('GET', '/accounts')).body as { id: string; name: string; balance: number }[];
    const holiday = (await accounts()).find((account) => account.name === 'Holiday') as { id: string; balance: number };
    const move = {
      account_id: 'acc_mock_monzo',
      id: 'tx_move',
      amount: -2000,
      created: '2026-12-14T10:00:00Z',
      settled: '2026-12-14T10:00:00Z',
    };
    expect(await (await send({ type: 'transaction.created', data: { ...move, ...pot('pot_mock_holiday') } })).json()).toEqual({
      imported: 1,
    });
    expect((await accounts()).find((account) => account.id === holiday.id)?.balance).toBe(holiday.balance + 2000);
    const [side] = (await monzoApp.call('GET', `/transactions?accountId=${accountId}`)).body.items;
    expect(side).toMatchObject({
      payee: 'Transfer',
      originalPayee: 'Holiday',
      amount: -2000,
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: holiday.id,
    });

    const pending = { ...move, id: 'tx_waiting', amount: 1500, settled: '', ...pot('pot_mock_holiday') };
    expect(await (await send({ type: 'transaction.created', data: pending })).json()).toEqual({ imported: 0 });
    expect((await accounts()).find((account) => account.id === holiday.id)?.balance).toBe(holiday.balance + 2000);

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
    for (const data of [{ decline_reason: 'INSUFFICIENT_FUNDS' }, { amount: 0 }, { amount: 0, id: undefined }]) {
      expect(await (await send({ type: 'transaction.created', data: { ...base, ...data } })).json()).toEqual({ ignored: true });
    }
    expect(logs.filter((line) => line.startsWith('[webhook] Ignored: a transaction the app leaves out'))).toHaveLength(3);
    for (const missing of ['id', 'created', 'description', 'amount']) {
      const data: Record<string, unknown> = { ...base };
      delete data[missing];
      expect(await (await send({ type: 'transaction.created', data })).json()).toEqual({ ignored: true });
    }
    expect(logs.filter((line) => line.startsWith('[webhook] Ignored: the transaction’s details are missing'))).toHaveLength(4);
  });

  it('logs a message it can’t read', async () => {
    const response = await monzoApp.app.request(`${SITE}${hookPath}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nope":1}',
    });
    expect(response.status).toBe(400);
    await monzoApp.app.request(`${SITE}${hookPath}`, { method: 'POST', body: new TextEncoder().encode('plain') });
    expect(logs).toContain('[webhook] Monzo called the webhook {"contentType":null}');
    expect(logs).toContain('[webhook] Monzo’s message wasn’t in the shape expected {"body":"{\\"nope\\":1}"}');
  });

  const sentTo = async (path: string) => (await monzoApp.call('GET', path)).body;

  const assign = (categoryId: string, amount: number) => monzoApp.call('PUT', `/budget/2026-12/categories/${categoryId}`, { amount });

  const pots = async () =>
    Object.fromEntries(((await sentTo('/pots')).pots as { name: string; balance: number }[]).map((pot) => [pot.name, pot.balance]));

  describe('paying from the wrong pot', () => {
    let accountId: string;
    let ids: Record<'junk' | 'rent' | 'loose', string>;
    const pay = ({ id, amount, data = {} }: { id: string; amount: number; data?: Record<string, unknown> }) =>
      send({
        type: 'transaction.created',
        data: { account_id: 'acc_mock_monzo', id, amount, created: '2026-12-14T09:00:00Z', description: 'KEBAB', settled: '', ...data },
      });
    const settled = { settled: '2026-12-14T09:00:00Z' };

    beforeEach(async () => {
      accountId = await link();
      const { id: groupId } = (await monzoApp.call('POST', '/groups', { name: 'All' })).body;
      const category = async (name: string, potId?: string) => {
        const { id } = (await monzoApp.call('POST', '/categories', { groupId, name })).body;
        if (potId) await monzoApp.call('PATCH', `/categories/${String(id)}`, { potId });
        return id as string;
      };
      ids = {
        junk: await category('Junk food', 'pot_mock_holiday'),
        rent: await category('Rent', 'pot_mock_bills'),
        loose: await category('Loose'),
      };
      for (const [word, categoryId] of [
        ['kebab', ids.junk],
        ['landlady', ids.rent],
        ['loose', ids.loose],
      ] as const)
        await monzoApp.call('POST', '/rules', {
          name: word,
          query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: word }]),
          categoryId,
        });
      await assign(ids.junk, 10_000);
      await assign(ids.rent, 5000);
      await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
      await monzoApp.call('POST', '/pots/sync');
      expect(await pots()).toMatchObject({ Holiday: 10_000, Bills: 5000 });
    });

    it('takes the money out of the category’s pot while the payment is still pending, once', async () => {
      const main = await monzoApp.bank.mainBalance(accountId);
      expect((await pay({ id: 'tx_1', amount: -500 })).status).toBe(200);
      expect(await pots()).toMatchObject({ Holiday: 9500, Bills: 5000 });
      expect(await monzoApp.bank.mainBalance(accountId)).toBe(main + 500);
      expect(logs).toContainEqual(expect.stringMatching(/^\[pots\] Repaid a payment from its pot .*"amount":-500,"status":"done"/));

      await pay({ id: 'tx_1', amount: -500 });
      expect((await monzoApp.call('POST', '/pots/sync')).body.made).toEqual([]);
      await pay({ id: 'tx_1', amount: -500, data: settled });
      expect((await monzoApp.call('POST', '/pots/sync')).body.made).toEqual([]);
      expect(await pots()).toMatchObject({ Holiday: 9500, Bills: 5000 });

      await pay({ id: 'tx_2', amount: -500, data: settled });
      expect(await pots()).toMatchObject({ Holiday: 9000 });
      await assign(ids.junk, 10_500);
      await monzoApp.call('POST', '/pots/sync');
      expect(await pots()).toMatchObject({ Holiday: 9500 });
      await pay({ id: 'tx_3', amount: -500 });
      expect(await pots()).toMatchObject({ Holiday: 9000 });
      await assign(ids.junk, 11_000);
      await monzoApp.call('POST', '/pots/sync');
      await pay({ id: 'tx_4', amount: -500 });
      expect(await pots()).toMatchObject({ Holiday: 9000 });
    });

    it('leaves other moves waiting to be confirmed, and pays back the pot that paid', async () => {
      await assign(ids.rent, 4000);
      await pay({ id: 'tx_1', amount: -500 });
      expect(await pots()).toMatchObject({ Holiday: 9500, Bills: 5000 });
      await assign(ids.rent, 5000);

      await monzoApp.bank.movePot({ accountId, potId: 'pot_mock_bills', amount: -700, dedupeId: 'paid-from-bills' });
      await pay({ id: 'tx_2', amount: -700, data: { ...settled, metadata: { pot_id: 'pot_mock_bills' } } });
      expect(await pots()).toMatchObject({ Holiday: 8800, Bills: 5000 });
      const move = vi.spyOn(monzoApp.bank, 'movePot');
      await pay({ id: 'tx_3', amount: -300, data: { ...settled, description: 'LANDLADY', metadata: { pot_id: 'pot_mock_bills' } } });
      expect(move).not.toHaveBeenCalled();
    });

    it('moves nothing when it’s off, or for money in, no category, or a category without a pot', async () => {
      const move = vi.spyOn(monzoApp.bank, 'movePot');
      await pay({ id: 'tx_in', amount: 500, data: settled });
      await pay({ id: 'tx_unknown', amount: -500, data: { description: 'WHO KNOWS' } });
      await pay({ id: 'tx_loose', amount: -500, data: { description: 'LOOSE' } });
      await monzoApp.call('PATCH', '/pots/settings', { enabled: false });
      await pay({ id: 'tx_off', amount: -500 });
      expect(move).not.toHaveBeenCalled();
    });

    it('counts a pending payment paired with a split typed in by its parts', async () => {
      const typed = await monzoApp.call('POST', '/transactions/by-hand', {
        accountId,
        date: '2026-12-14',
        amount: -900,
        payee: 'Kebab',
        categoryId: null,
        splits: [
          { categoryId: ids.junk, amount: -600 },
          { categoryId: ids.rent, amount: -300 },
        ],
      });
      expect(typed.status).toBe(201);
      await pay({ id: 'tx_split', amount: -900 });
      expect(await pots()).toMatchObject({ Holiday: 9400, Bills: 4700 });
      expect(await monzoApp.repository.pending.spentCategories(accountId, 'tx_split')).toEqual([ids.junk, ids.rent]);
      await pay({ id: 'tx_split', amount: -900, data: settled });
      expect((await monzoApp.repository.pending.spentCategories(accountId, 'tx_split')).toSorted(inTextOrder)).toEqual(
        [ids.junk, ids.rent].toSorted(inTextOrder),
      );
      expect((await monzoApp.call('POST', '/pots/sync')).body.made).toEqual([]);
    });

    it('still records the payment when the money can’t be moved, and tries again when it settles', async () => {
      const read = vi.spyOn(monzoApp.bank, 'pots').mockRejectedValueOnce(new Error('Monzo is down'));
      expect((await pay({ id: 'tx_1', amount: -500 })).status).toBe(200);
      expect(logs).toContainEqual(expect.stringMatching(/^\[pots\] Couldn’t repay a payment from its pot .*Monzo is down/));
      read.mockRestore();
      expect(await pots()).toMatchObject({ Holiday: 10_000 });

      await pay({ id: 'tx_1', amount: -500, data: settled });
      expect(await pots()).toMatchObject({ Holiday: 9500 });
    });

    it('gives up when another sync is still moving money', async () => {
      const wait = POT_SYNC_LOCK.waitMs;
      POT_SYNC_LOCK.waitMs = 0;
      try {
        await monzoApp.repository.settings.claimLock({
          key: 'potSyncLock',
          token: 'other',
          now: NOW.toISOString(),
          until: new Date(NOW.getTime() + 60_000).toISOString(),
        });
        await pay({ id: 'tx_1', amount: -500 });
        expect(logs).toContainEqual(expect.stringMatching(/^\[pots\] Didn’t repay a payment: another pot sync was still going/));
        expect(await pots()).toMatchObject({ Holiday: 10_000 });
      } finally {
        POT_SYNC_LOCK.waitMs = wait;
      }
    });

    it('leaves it to auto budget when that ran, as it brings every pot into line', async () => {
      await monzoApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
      const repay = vi.spyOn(PotSync.prototype, 'repay');
      vi.spyOn(AutoBudgeter.prototype, 'afterSync').mockResolvedValueOnce({ id: 'run' } as AutoBudgetRun);
      await pay({ id: 'tx_1', amount: -500, data: settled });
      expect(repay).not.toHaveBeenCalled();
    });
  });

  it('splits pay that comes early with expenses in it, before auto budget shares out the rest', async () => {
    await link();
    const { id: groupId } = (await monzoApp.call('POST', '/groups', { name: 'All' })).body;
    const category = async (name: string) => (await monzoApp.call('POST', '/categories', { groupId, name })).body.id as string;
    const [expenses, savings] = [await category('Expenses'), await category('Savings')];
    await monzoApp.call('PUT', `/budget/2026-12/categories/${savings}/target`, { amount: 100_000_000 });
    await monzoApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    const { id } = (
      await monzoApp.call('POST', '/recurring', {
        name: 'Salary',
        frequency: 'monthly',
        amount: 300_000,
        anchorDate: '2026-12-18',
        categoryId: INCOME_CATEGORY_ID,
        isSalary: true,
        query: 'payee ~ "acme payroll" and amount >= 2700 and amount <= 3300',
      })
    ).body;
    const splits = [
      { categoryId: INCOME_CATEGORY_ID, amount: 300_000 },
      { categoryId: expenses, amount: 140_000 },
    ];
    expect(
      (await monzoApp.call('PUT', `/recurring/${String(id)}/changes/2026-12-18`, { date: '2026-12-14', amount: 440_000, splits })).status,
    ).toBe(200);
    const before = (await monzoApp.call('GET', '/budget/2026-12')).body.readyToAssign;

    const data = {
      account_id: 'acc_mock_monzo',
      id: 'tx_pay',
      amount: 441_250,
      created: '2026-12-14T06:00:00Z',
      description: 'ACME PAYROLL',
    };
    await send({ type: 'transaction.created', data: { ...data, settled: '2026-12-14T06:00:00Z' } });
    const [salary] = (await monzoApp.call('GET', '/transactions?q=payee ~ "acme payroll"')).body.items;
    expect(salary).toMatchObject({
      categoryId: 'split',
      recurringId: id,
      splits: [{ amount: 301_250 }, { categoryId: expenses, amount: 140_000 }],
    });
    const budget = (await monzoApp.call('GET', '/budget/2026-12')).body;
    const available = Object.fromEntries(
      budget.groups[0].categories.map((line: { name: string; available: number }) => [line.name, line.available]),
    );
    expect(available).toEqual({ Expenses: 0, Savings: before + 441_250 });
    const { runs } = (await monzoApp.call('GET', '/budget/auto/runs')).body;
    expect(runs[0].outcome.steps[0]).toMatchObject({ categoryName: 'Expenses', amount: -140_000, reason: { kind: 'overfunded', goal: 0 } });
    expect(budget.readyToAssign).toBe(0);
  });

  it('ignores other events and unknown accounts, and has Monzo try again when recording fails', async () => {
    await link();
    expect(await (await send({ type: 'balance.updated' })).json()).toEqual({ ignored: true });
    expect(await (await send({ type: 'transaction.created', data: {} })).json()).toEqual({ ignored: true });

    const transaction = { account_id: 'acc_other', id: 'tx_1', amount: -100, created: '2026-12-14T09:00:00Z', description: 'X' };
    expect(await (await send({ type: 'transaction.created', data: transaction })).json()).toEqual({ ignored: true });

    vi.spyOn(monzoApp.repository.pending, 'savePending').mockRejectedValueOnce(new Error('Database asleep'));
    const failed = await send({ type: 'transaction.created', data: { ...transaction, account_id: 'acc_mock_monzo' } });
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: 'Database asleep' });

    await monzoApp.monzoMock.request('/mock/expire', { method: 'POST' });
    expect(logs).toEqual(
      expect.arrayContaining([
        '[webhook] Ignored: not about a transaction {"type":"balance.updated","account":null}',
        '[webhook] Ignored: no linked account has that Monzo id {"monzoAccount":"acc_other"}',
        '[webhook] Recording failed, so Monzo will try again {"monzoAccount":"acc_mock_monzo","transaction":"tx_1","amount":-100,"settled":false,"error":"Database asleep"}',
      ]),
    );
    const daily = await ownersReport<{ webhooks: { error?: string }[] }>(await cron(SITE));
    expect(daily.webhooks[0]?.error).toMatch(/re-approve access every 90 days/);
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Couldn’t register the webhook \(daily sync\) .*re-approve access/));

    const [status] = (await monzoApp.call('GET', '/bank/webhooks')).body;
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
    const statuses = async () => (await monzoApp.call('GET', '/bank/webhooks')).body;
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

    const checked = await monzoApp.app.request(`${SITE}/api/bank/webhooks/check`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(((await checked.json()) as { address: string }[])[0]?.address).toBe(`${SITE}/api/webhooks/monzo/…`);
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Webhook checked \(checked by hand\)/));
  });

  it('has none to register without a linked account', async () => {
    await monzoApp.app.request(`${SITE}/api/cron/sync`, { headers: { authorization: 'Bearer cron' } });
    expect(logs).toContain('[webhook] No linked accounts to have webhooks (daily sync)');
  });
});
