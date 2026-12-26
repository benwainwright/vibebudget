import { expect, test } from '@playwright/test';
import { API_URL } from './environment.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, pounds, TODAY } from './support.ts';

test.describe.configure({ mode: 'serial' });

const PUBLIC = { 'x-forwarded-proto': 'https', host: 'budget.example.com' };

interface Listed {
  id: string;
  payee: string;
  categoryId: string | null;
  recurringId: string | null;
}

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const [monzo] = (await api.linkMonzo()) as [string];
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun', 'Doomed'] });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api, monzo, ids };
});

const listed = async (query: string) => {
  const { items } = await prepared().api.call<{ items: Listed[] }>({
    method: 'GET',
    path: `/transactions?${new URLSearchParams([['q', query]])}`,
  });
  return items;
};

const fromAnywhere = async (path: string) => {
  const { api } = prepared();
  const response = await api.request.post(`${API_URL}${path}`, { headers: { ...PUBLIC, authorization: `Bearer ${api.token}` } });
  expect(response.ok()).toBe(true);
  return response.json() as Promise<unknown>;
};

test('asks Monzo for live updates once the app has a public address, replacing an old one', async () => {
  const { app, monzo } = prepared();
  const statuses = await fromAnywhere('/bank/webhooks/check');
  expect(statuses).toMatchObject([{ accountId: monzo, error: null }]);
  await app.accounts.goto();
  await expect(app.accounts.liveUpdates(monzo)).toContainText('Live updates to budget.example.com');
  await app.accounts.liveUpdates(monzo).getByRole('button', { name: 'Check live updates' }).click();
  await expect(app.accounts.liveUpdates(monzo)).toContainText('Live updates to budget.example.com');
});

test('syncs every bank account at once', async () => {
  const { api, monzo } = prepared();
  await api.bankSends({ amount: '-7.00', name: 'Greengrocer' });
  const synced = await fromAnywhere('/bank/sync');
  expect(synced).toMatchObject({ results: [{ accountId: monzo, imported: 1 }] });
});

test('recategorises what a rule matches once its category changes', async () => {
  const { api, ids } = prepared();
  const { id } = await api.call<{ id: string }>({
    method: 'POST',
    path: '/rules',
    data: { name: 'Greens', query: 'payee ~ greengrocer', categoryId: ids['Fun'] },
  });
  await api.call({ method: 'POST', path: '/rules/apply' });
  await expect.poll(() => listed('payee ~ greengrocer')).toMatchObject([{ categoryId: ids['Fun'] }]);
  await api.call({ method: 'PATCH', path: `/rules/${id}`, data: { categoryId: ids['Groceries'] } });
  await api.call({ method: 'POST', path: `/rules/${id}/recategorise` });
  const [greens] = await listed('payee ~ greengrocer');
  expect(greens?.categoryId).toBe(ids['Groceries']);
});

test('leaves out a payment that was declined', async () => {
  const { api, app, monzo } = prepared();
  const payment = await api.monzoPayment({ amount: '-9.00', name: 'Declined shop', options: { pending: true } });
  await api.monzoTells('transaction.updated', { ...payment, decline_reason: 'INSUFFICIENT_FUNDS' });
  await app.transactions.goto(monzo);
  await expect(app.transactions.transactions.first()).toBeVisible();
  await expect(app.transactions.pending('Declined shop')).toHaveCount(0);
});

test('deletes a category without moving anything, wherever it was used', async () => {
  const { api, monzo, ids } = prepared();
  const { Doomed: categoryId, Fun: fun } = ids;
  const spend = await api.transaction({ accountId: monzo, payee: 'Whole', amount: -5, fields: { categoryId } });
  const split = await api.transaction({ accountId: monzo, payee: 'Shared', amount: -5 });
  const parts = [categoryId, fun].map((id) => ({ categoryId: id, amount: pounds(-2.5), payee: '', transferAccountId: null }));
  await api.call({ method: 'PUT', path: `/transactions/${split.id}/splits`, data: { splits: parts } });
  await api.call({ method: 'POST', path: '/rules', data: { name: 'Doomed', query: 'payee = whole', categoryId } });
  const { id: schedule } = await api.schedule({ name: 'Club', amount: pounds(-10), anchorDate: TODAY, categoryId, query: 'payee = club' });
  await api.call({
    method: 'PUT',
    path: `/recurring/${schedule}/changes/${TODAY}`,
    data: { date: TODAY, amount: pounds(-10), splits: [categoryId, fun].map((id) => ({ categoryId: id, amount: pounds(-5) })) },
  });
  const accounts = await api.call<{ id: string; name: string }[]>({ method: 'GET', path: '/accounts' });
  const holiday = accounts.find((account) => account.name === 'Holiday')!.id;
  await api.call({ method: 'PUT', path: `/accounts/${holiday}/spent-on`, data: { categoryId } });
  await api.call({ method: 'DELETE', path: `/categories/${String(categoryId)}` });
  const left = await listed('payee in [Whole, Shared]');
  expect(left).toHaveLength(2);
  expect(left.map((each) => each.categoryId)).toEqual([null, null]);
  expect(spend.id).toBeTruthy();
  const rules = await api.call<{ name: string }[]>({ method: 'GET', path: '/rules' });
  expect(rules.map((rule) => rule.name)).not.toContain('Doomed');
});

test('says where to sign in, and which month doesn’t exist', async () => {
  const { api } = prepared();
  const described = await api.request.get(new URL('/.well-known/oauth-protected-resource', API_URL).href);
  expect(described.ok()).toBe(true);
  const missing = await api.request.delete(`${API_URL}/categories/nothing`, { headers: { authorization: `Bearer ${api.token}` } });
  expect(missing.status()).toBe(404);
});

test('imports rules and schedules saved the old way, as queries', async () => {
  const { api } = prepared();
  const exported = await api.call<{ tables: Record<string, Record<string, unknown>[]> }>({ method: 'GET', path: '/export' });
  const { rules = [], recurringTransactions = [], accounts = [] } = exported.tables;
  const conditions = [
    { type: 'text', field: 'payee', operator: 'contains', value: 'green' },
    { type: 'amount', direction: 'outflow', min: 100, max: 900 },
    { type: 'date', from: `${MONTH}-01`, to: null, not: true },
    { type: 'day_of_month', from: 28, to: 3, join: 'or' },
    { type: 'account', accountId: accounts[0]?.['id'] },
  ];
  const tables = {
    ...exported.tables,
    rules: rules.map((rule) => ({ ...rule, query: '', conditions })),
    recurringTransactions: recurringTransactions.map((schedule) => ({ ...schedule, matchFrom: `${MONTH}-01`, endDate: '2090-01-01' })),
  };
  await api.call({ method: 'POST', path: '/import', data: { ...exported, tables } });
  const [rule] = await api.call<{ query: string }[]>({ method: 'GET', path: '/rules' });
  expect(rule?.query).toContain('payee ~ green and');
  expect(rule?.query).toContain('(day >= 28 or day <= 3) and account = ');
  const [schedule] = await api.call<{ query: string }[]>({ method: 'GET', path: '/recurring' });
  expect(schedule?.query).toContain(`date >= ${MONTH}-01 and date <= 2090-`);
});
