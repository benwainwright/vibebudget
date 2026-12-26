import { required } from '@budget/core';
import { expect } from '@playwright/test';
import { API_URL, MOCK_BANK_URL } from './environment.ts';
import { daysFromToday } from './days.ts';
import { type Api, pounds, TODAY } from './support.ts';
import { test } from './with-api.ts';

const HOLIDAY = 'pot_mock_holiday';

const link = async (api: Api) => {
  const [accountId] = await api.linkMonzo();
  return required(accountId);
};

const spendByHand = async (api: Api, entry: Record<string, unknown>) =>
  api.call<{ id: string }>({ method: 'POST', path: '/transactions/by-hand', data: { date: TODAY, ...entry } });

const pendingPayments = async (api: Api) =>
  api.call<{ importId: string; payee: string; amount: number; typedId?: string }[]>({ method: 'GET', path: '/pending' });

test('renews Monzo’s access by itself when it wears out', async ({ api }) => {
  const monzo = await link(api);
  await api.wearOutAccess();
  await api.bankSends({ amount: '-6.00', name: 'Bakery' });
  expect(await api.sync(monzo)).toMatchObject({ imported: 1 });
  await api.wearOutAccess();
  await api.bankSends({ amount: '-7.00', name: 'Florist' });
  expect(await api.sync(monzo)).toMatchObject({ imported: 1 });
});

test('asks for Monzo to be connected again once access has ended', async ({ api }) => {
  const monzo = await link(api);
  await api.request.post(`${MOCK_BANK_URL}/mock/reset`);
  expect(await api.refusal({ method: 'POST', path: `/accounts/${monzo}/sync` })).toBe(
    'Monzo access has ended. Reconnect Monzo to keep syncing.',
  );
  const accounts = await api.call<{ id: string; bank: { status: string } | null }[]>({ method: 'GET', path: '/accounts' });
  expect(accounts.find((account) => account.id === monzo)?.bank?.status).toBe('expired');
});

test('moves live updates to the app’s new address', async ({ api }) => {
  await link(api);
  for (const host of ['old.example.com', 'new.example.com']) {
    const headers = { 'x-forwarded-proto': 'https', host, authorization: `Bearer ${api.token}` };
    const checked = await api.request.post(`${API_URL}/bank/webhooks/check`, { headers });
    expect(checked.ok()).toBe(true);
  }
  const listed = await api.request.get(`${MOCK_BANK_URL}/monzo/mock/webhooks`);
  const { webhooks } = (await listed.json()) as { webhooks: { url: string }[] };
  expect(webhooks.map(({ url }) => new URL(url).host)).toEqual(['new.example.com']);
});

test('takes a bill paid from a pot out of that pot, once', async ({ api }) => {
  const monzo = await link(api);
  await api.bankSends({ amount: '-20.00', name: 'Water', potId: HOLIDAY });
  await api.bankSends({ amount: '-30.00', name: 'Power', potId: HOLIDAY, listMove: true });
  await api.sync(monzo);
  await api.sync(monzo);
  const holiday = await api.accountNamed('Holiday');
  const moves = await api.transactions({ accountId: holiday });
  const taken = moves.filter((move) => move.amount < 0).map((move) => move.amount);
  expect(taken.toSorted((first, second) => first - second)).toEqual([pounds(-30), pounds(-20)]);
});

test('recognises the bank’s side of a transfer that was entered by hand', async ({ api }) => {
  const monzo = await link(api);
  const cash = await api.account({ name: 'Cash', startingBalance: 200 });
  const fields = { categoryId: 'transfer', transferAccountId: monzo };
  for (const date of [TODAY, daysFromToday(-1)]) {
    await api.transaction({ accountId: cash.id, payee: '', amount: -50, fields: { ...fields, date } });
  }
  await api.bankSends({ amount: '50.00', name: 'Cash paid in' });
  await api.sync(monzo);
  const fromCash = await api.transactions({ accountId: monzo, search: 'amount = 50' });
  expect(fromCash.map((side) => side.source).toSorted((first, second) => first.localeCompare(second))).toEqual(['bank', 'manual']);

  for (const name of ['Paid in', 'Paid in again']) {
    await api.bankSends({ amount: '35.00', name });
  }
  await api.sync(monzo);
  await api.transaction({ accountId: cash.id, payee: '', amount: -35, fields });
  const paidIn = await api.transactions({ accountId: monzo, search: 'amount = 35' });
  expect(paidIn).toHaveLength(2);
  expect(paidIn.filter((side) => side.transferAccountId === cash.id)).toHaveLength(1);
});

test('splits a scheduled payment as planned when it arrives', async ({ api }) => {
  const monzo = await link(api);
  const ids = await api.categories({ Bills: ['Phone', 'Broadband'] });
  const [phone, broadband] = [required(ids['Phone']), required(ids['Broadband'])];
  const { id } = await api.schedule({
    name: 'Telecom',
    amount: pounds(-40),
    anchorDate: TODAY,
    categoryId: phone,
    query: 'payee = Telecom',
  });
  const splits = [
    { categoryId: phone, amount: pounds(-15) },
    { categoryId: broadband, amount: pounds(-25) },
  ];
  await api.call({ method: 'PUT', path: `/recurring/${id}/changes/${TODAY}`, data: { date: TODAY, amount: pounds(-40), splits } });
  await api.bankSends({ amount: '-42.00', name: 'Telecom' });
  await api.sync(monzo);
  const [paid] = await api.transactions({ search: 'payee = Telecom', accountId: monzo });
  expect(paid?.splits).toMatchObject([
    { categoryId: phone, amount: pounds(-17) },
    { categoryId: broadband, amount: pounds(-25) },
  ]);
});

test('splits an overdue payment as planned when it is matched by hand', async ({ api }) => {
  const { id: cash } = await api.account({ name: 'Cash', startingBalance: 500 });
  const ids = await api.categories({ Bills: ['Phone', 'Broadband'] });
  const due = daysFromToday(-2);
  const { id } = await api.schedule({ name: 'Telecom', amount: pounds(-40), anchorDate: due });
  const splits = Object.values(ids).map((categoryId) => ({ categoryId, amount: pounds(-20) }));
  await api.call({ method: 'PUT', path: `/recurring/${id}/changes/${due}`, data: { date: due, amount: pounds(-40), splits } });
  const paid = await api.transaction({ accountId: cash, payee: 'Shop', amount: -40, fields: { date: due } });
  await api.call({ method: 'POST', path: `/recurring/${id}/payments/${due}`, data: { transactionId: paid.id } });
  const [split] = await api.transactions({ search: 'payee = Shop' });
  expect(split?.splits).toHaveLength(2);
});

test('pairs the closest of several entries typed in with the bank’s payment', async ({ api }) => {
  const monzo = await link(api);
  const near = await spendByHand(api, { accountId: monzo, amount: pounds(-10), payee: 'Corner shop' });
  const far = await spendByHand(api, { accountId: monzo, amount: pounds(-10), payee: 'Corner shop', date: daysFromToday(-2) });
  await api.bankSends({ amount: '-10.00', name: 'Corner shop' });
  await api.sync(monzo);
  const waiting = await api.call<{ id: string }[]>({ method: 'GET', path: '/transactions/awaiting' });
  expect(waiting.map(({ id }) => id)).toEqual([far.id]);
  expect(near.id).not.toBe(far.id);

  for (const day of [0, -1]) {
    await api.bankSends({ amount: '-12.00', name: 'Greengrocer', date: daysFromToday(day) });
  }
  await api.sync(monzo);
  const typed = await spendByHand(api, { accountId: monzo, amount: pounds(-12), payee: 'Greengrocer', date: daysFromToday(-1) });
  const greens = await api.transactions({ accountId: monzo, search: 'payee = Greengrocer' });
  expect(greens).toHaveLength(2);
  expect(greens.find(({ id }) => id === typed.id)).toMatchObject({ date: daysFromToday(-1), source: 'bank' });
});

test('pairs entries typed in with payments that haven’t settled', async ({ api }) => {
  const monzo = await link(api);
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  const splits = Object.values(ids).map((categoryId) => ({ categoryId, amount: pounds(-9), payee: '' }));
  await spendByHand(api, { accountId: monzo, amount: pounds(-18), payee: 'Deli', date: daysFromToday(-1) });
  const typed = await spendByHand(api, { accountId: monzo, amount: pounds(-18), payee: 'Deli', splits });
  const plain = await spendByHand(api, { accountId: monzo, amount: pounds(-6), payee: 'Kiosk' });
  await api.bankSendsPending('-18.00', 'Deli');
  await api.bankSendsPending('-6.00', 'Kiosk');
  await api.sync(monzo);
  const pending = await pendingPayments(api);
  const [deli, kiosk] = ['Deli', 'Kiosk'].map((payee) => required(pending.find((payment) => payment.payee === payee)));
  expect(deli?.typedId).toBe(typed.id);
  expect(kiosk?.typedId).toBe(plain.id);

  const bought = await api.call({
    method: 'PUT',
    path: `/pending/${monzo}/${String(kiosk?.importId)}`,
    data: { categoryId: ids['Fun'], transferAccountId: null },
  });
  expect(bought['categoryId']).toBe(ids['Fun']);
  const split = {
    method: 'PUT',
    path: `/pending/${monzo}/${String(deli?.importId)}`,
    data: { categoryId: ids['Fun'], transferAccountId: null },
  };
  expect(await api.refusal(split)).toBe('Change the split on the home page’s list, once it settles');
});

test('offers other pending payments, closest first, to pair by hand', async ({ api }) => {
  const monzo = await link(api);
  await api.bankSendsPending('-55.00', 'Theatre');
  await api.bankSendsPending('-80.00', 'Opera');
  await api.sync(monzo);
  const typed = await spendByHand(api, { accountId: monzo, amount: pounds(-60), payee: 'Night out' });
  const options = await api.call<{ payee: string; importId: string; accountId: string }[]>({
    method: 'GET',
    path: `/transactions/${typed.id}/pending-options`,
  });
  expect(options.map((option) => option.payee).slice(0, 2)).toEqual(['Theatre', 'Opera']);
  const [theatre] = options;
  await api.call({
    method: 'POST',
    path: `/transactions/${typed.id}/pair-pending`,
    data: { accountId: monzo, importId: theatre?.importId },
  });
  const other = await spendByHand(api, { accountId: monzo, amount: pounds(-61), payee: 'Evening' });
  const taken = { method: 'POST', path: `/transactions/${other.id}/pair-pending`, data: { accountId: monzo, importId: theatre?.importId } };
  expect(await api.refusal(taken)).toBe('That pending payment is already paired');
});

test('keeps a payment settled by hand as one when the bank settles it for another amount', async ({ api }) => {
  const monzo = await link(api);
  await api.bankSendsPending('-14.00', 'Taxi');
  await api.sync(monzo);
  const pending = await pendingPayments(api);
  const taxi = required(pending.find((payment) => payment.payee === 'Taxi'));
  await api.call({ method: 'POST', path: `/pending/${monzo}/${taxi.importId}/settle` });
  await api.settlePending();
  await api.sync(monzo);
  await expect.poll(async () => api.transactions({ accountId: monzo, search: 'payee = Taxi' })).toHaveLength(1);
});

test('moves the other sides of a split along with its date', async ({ api }) => {
  const { id: cash } = await api.account({ name: 'Cash', startingBalance: 100 });
  const { id: savings } = await api.account({ name: 'Savings' });
  const ids = await api.categories({ Everyday: ['Groceries'] });
  const spent = await api.transaction({ accountId: cash, payee: 'Market', amount: -30 });
  const splits = [
    { categoryId: ids['Groceries'], amount: pounds(-10), payee: '', transferAccountId: null },
    { categoryId: 'transfer', amount: pounds(-20), payee: '', transferAccountId: savings },
  ];
  await api.call({ method: 'PUT', path: `/transactions/${spent.id}/splits`, data: { splits } });
  await api.call({ method: 'PATCH', path: `/transactions/${spent.id}`, data: { date: daysFromToday(-3) } });
  const [saved] = await api.transactions({ accountId: savings });
  expect(saved).toMatchObject({ date: daysFromToday(-3), amount: pounds(20) });
});

test('pages through transactions in any order', async ({ api }) => {
  const { id: accountId } = await api.account({ name: 'Cash' });
  for (const [index, payee] of ['Cafe', 'Bar', 'Arcade'].entries()) {
    await api.transaction({ accountId, payee, amount: -index - 1 });
  }
  for (const sorting of [{ sort: 'payee', order: 'asc' }, {}]) {
    const first = await api.call<{ items: { payee: string }[]; nextCursor: string }>({
      method: 'GET',
      path: `/transactions?${new URLSearchParams({ accountId, limit: '2', ...sorting }).toString()}`,
    });
    const rest = await api.transactions({ accountId, limit: '2', cursor: first.nextCursor, ...sorting });
    expect(rest).toHaveLength(1);
    expect(first.items.map(({ payee }) => payee)).not.toContain(rest[0]?.payee);
  }
  expect(await api.refusal({ method: 'GET', path: '/transactions?cursor=nonsense' })).toBe('That page link is no longer valid');
});
