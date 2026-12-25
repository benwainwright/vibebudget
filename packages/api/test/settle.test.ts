import { SPLIT_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;
let bank: string;
let cash: string;
let food: string;

beforeEach(async () => {
  testApp = await createTestApp();
  await testApp.repository.bankLinks.createBankLink({
    id: 'link',
    externalId: 'user',
    status: 'linked',
    historyDays: 90,
    accessExpiresAt: '2027-03-14T12:00:00.000Z',
  });
  bank = await testApp.repository.bankLinks.createLinkedAccount({
    name: 'Current',
    currency: 'GBP',
    bankLinkId: 'link',
    externalId: 'ext',
  });
  cash = (await testApp.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body.id;
  const group = (await testApp.call('POST', '/groups', { name: 'Everyday' })).body;
  food = (await testApp.call('POST', '/categories', { groupId: group.id, name: 'Food' })).body.id;
});
afterEach(async () => {
  await testApp.close();
});

const pending = (importId: string, fields: Record<string, unknown> = {}) => ({
  importId,
  date: '2026-12-15',
  amount: -1250,
  payee: 'PRET',
  memo: 'card',
  ...fields,
});
const settle = (importId: string, accountId = bank) => testApp.call('POST', `/pending/${accountId}/${importId}/settle`);
const listPending = async () => (await testApp.call('GET', '/pending')).body.map((payment: { importId: string }) => payment.importId);
const inAccount = async (accountId = bank) => (await testApp.call('GET', `/transactions?accountId=${accountId}`)).body.items;

describe('settling a pending payment by hand', () => {
  it('puts it in the ledger with its category, and the bank’s settling it later only corrects it', async () => {
    await testApp.repository.pending.replacePending(bank, [pending('p1'), pending('p2')]);
    await testApp.call('PUT', `/pending/${bank}/p1`, { categoryId: food, transferAccountId: null });
    const settled = await settle('p1');
    expect(settled.status).toBe(200);
    expect(settled.body).toMatchObject({
      payee: 'PRET',
      amount: -1250,
      categoryId: food,
      categoryByHand: true,
      source: 'bank',
      memo: 'card',
    });
    expect(await listPending()).toEqual(['p2']);
    expect((await testApp.call('GET', '/accounts')).body.find((first: { id: string }) => first.id === bank).balance).toBe(-1250);

    await testApp.repository.pending.replacePending(bank, [pending('p1'), pending('p2')]);
    await testApp.repository.pending.savePending(bank, pending('p1'));
    expect(await listPending()).toEqual(['p2']);

    expect(await testApp.repository.imports.importNew(bank, [pending('p1', { amount: -1400, date: '2026-12-16' })])).toEqual([]);
    expect(await inAccount()).toEqual([
      expect.objectContaining({ id: settled.body.id, amount: -1400, date: '2026-12-16', categoryId: food }),
    ]);
    await testApp.repository.imports.importNew(bank, [pending('p1', { amount: -1500 })]);
    expect((await inAccount())[0].amount).toBe(-1400);
  });

  it('keeps a split as it is, and moves a transfer’s other side with it', async () => {
    await testApp.repository.pending.replacePending(bank, [pending('split'), pending('move', { amount: -2000 })]);
    const split = (await settle('split')).body;
    await testApp.call('PUT', `/transactions/${String(split.id)}/splits`, {
      splits: [
        { amount: -1000, categoryId: food },
        { amount: -250, categoryId: food },
      ],
    });
    await testApp.call('PUT', `/pending/${bank}/move`, { categoryId: 'transfer', transferAccountId: cash });
    const move = (await settle('move')).body;
    expect(move).toMatchObject({ categoryId: 'transfer', transferAccountId: cash });
    expect(await inAccount(cash)).toEqual([expect.objectContaining({ amount: 2000, date: '2026-12-15' })]);

    await testApp.repository.imports.importNew(bank, [
      pending('split', { amount: -1300, date: '2026-12-17' }),
      pending('move', { amount: -2100, date: '2026-12-17' }),
    ]);
    const after = await inAccount();
    expect(after.find((tx: { id: string }) => tx.id === split.id)).toMatchObject({
      amount: -1250,
      date: '2026-12-17',
      categoryId: SPLIT_CATEGORY_ID,
    });
    expect(after.find((tx: { id: string }) => tx.id === move.id)).toMatchObject({ amount: -2100 });
    expect(await inAccount(cash)).toEqual([expect.objectContaining({ amount: 2100, date: '2026-12-17' })]);
  });

  it('becomes the one typed in it was paired with', async () => {
    const typed = (
      await testApp.call('POST', '/transactions/by-hand', {
        accountId: bank,
        date: '2026-12-14',
        amount: -1250,
        payee: 'Lunch',
        categoryId: food,
      })
    ).body;
    await testApp.repository.pending.replacePending(bank, [pending('p1')]);
    const settled = (await settle('p1')).body;
    expect(settled).toMatchObject({ id: typed.id, payee: 'Lunch', categoryId: food, awaitingBank: false, source: 'bank' });
    expect(await listPending()).toEqual([]);
    expect(await inAccount()).toHaveLength(1);
  });

  it('stays gone once deleted, and says when there’s no such payment', async () => {
    await testApp.repository.pending.replacePending(bank, [pending('p1')]);
    const settled = (await settle('p1')).body;
    await testApp.call('DELETE', `/transactions/${String(settled.id)}`);
    await testApp.repository.pending.replacePending(bank, [pending('p1')]);
    expect(await listPending()).toEqual([]);
    expect((await settle('p1')).status).toBe(404);
    expect((await settle('p1', cash)).status).toBe(404);
  });
});

describe('settling by hand with Monzo', () => {
  it('doesn’t list it as pending again, nor bring it in twice once Monzo settles it', async () => {
    await testApp.close();
    testApp = await createTestApp();
    const started = await testApp.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
    const url = new URL(started.body.link);
    const callback = new URL((await testApp.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');
    await testApp.call('POST', `/bank/links/${reference}/complete`, { code });
    const accountId = (await testApp.call('POST', `/bank/links/${reference}/complete`, { code })).body.accountIds[0];
    await testApp.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '-4.50', name: 'Deli', pending: true }),
    });
    await testApp.call('POST', `/accounts/${String(accountId)}/sync`);
    const deli = (await testApp.call('GET', '/pending')).body.find((payment: { payee: string }) => payment.payee === 'Deli');
    await settle(deli.importId, accountId);

    const delis = async () =>
      (await testApp.call('GET', `/transactions?accountId=${String(accountId)}`)).body.items.filter(
        (tx: { payee: string }) => tx.payee === 'Deli',
      );
    await testApp.call('POST', `/accounts/${String(accountId)}/sync`);
    expect((await testApp.call('GET', '/pending')).body.map((payment: { payee: string }) => payment.payee)).not.toContain('Deli');
    expect(await delis()).toHaveLength(1);
    await testApp.monzoMock.request('/mock/settle', { method: 'POST' });
    await testApp.call('POST', `/accounts/${String(accountId)}/sync`);
    expect(await delis()).toEqual([expect.objectContaining({ amount: -450 })]);
  });
});

describe('a pending payment that is a transfer', () => {
  it('has the payee transfers have, and settles with its own name kept', async () => {
    await testApp.repository.pending.replacePending(bank, [pending('move', { payee: 'ATM' })]);
    const chosen = await testApp.call('PUT', `/pending/${bank}/move`, { categoryId: 'transfer', transferAccountId: cash });
    expect(chosen.body).toMatchObject({ payee: 'Transfer', originalPayee: 'ATM' });
    expect((await testApp.call('GET', '/pending')).body).toEqual([expect.objectContaining({ payee: 'Transfer', originalPayee: 'ATM' })]);
    const settled = (await settle('move')).body;
    expect(settled).toMatchObject({ payee: 'Transfer', originalPayee: 'ATM' });
    expect((await testApp.call('PATCH', `/transactions/${String(settled.id)}`, { categoryId: food })).body.payee).toBe('ATM');
  });
});
