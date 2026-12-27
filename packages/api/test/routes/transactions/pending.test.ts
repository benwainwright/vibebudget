import { SPLIT_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { perTest } from '#test/support/per-test.ts';
import { createTestApp } from '#test/support/test-app.ts';

const testApp = perTest(() => createTestApp());

const seeded = perTest(async () => {
  await testApp.repository.bankLinks.createBankLink({
    id: 'link',
    externalId: 'user',
    status: 'linked',
    historyDays: 90,
    accessExpiresAt: '2027-03-14T12:00:00.000Z',
  });
  const bank = await testApp.repository.bankLinks.createLinkedAccount({
    name: 'Current',
    currency: 'GBP',
    bankLinkId: 'link',
    externalId: 'ext',
  });
  const account = await testApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
  const cash = account.id;
  const group = await testApp.call.body('POST', '/groups', { name: 'Everyday' });
  const category = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Food',
  });
  const food = category.id;
  return { bank, cash, food };
});

const pending = (importId: string, fields: Record<string, unknown> = {}) => ({
  importId,
  date: '2026-12-15',
  amount: -1250,
  payee: 'PRET',
  memo: 'card',
  ...fields,
});
const settle = (importId: string, accountId = seeded.bank) =>
  testApp.call('POST', `/pending/${accountId}/${importId}/settle`);
const listPending = async () => {
  const pending = await testApp.call.body('GET', '/pending');
  return pending.map((payment) => payment.importId);
};
const inAccount = async (accountId = seeded.bank) => {
  const { items } = await testApp.call.body('GET', `/transactions?accountId=${accountId}`);
  return items;
};

describe('settling a pending payment by hand', () => {
  it('puts it in the ledger with its category, and the bank’s settling it later only corrects it', async () => {
    await testApp.repository.pending.replacePending(seeded.bank, [pending('p1'), pending('p2')]);
    await testApp.call('PUT', `/pending/${seeded.bank}/p1`, {
      categoryId: seeded.food,
      transferAccountId: null,
    });
    const settled = await settle('p1');
    expect(settled.status).toBe(200);
    expect(settled.body).toMatchObject({
      payee: 'PRET',
      amount: -1250,
      categoryId: seeded.food,
      categoryByHand: true,
      source: 'bank',
      memo: 'card',
    });
    expect(await listPending()).toEqual(['p2']);
    const accounts = await testApp.call.body('GET', '/accounts');
    expect(accounts.find((first) => first.id === seeded.bank)!.balance).toBe(-1250);

    await testApp.repository.pending.replacePending(seeded.bank, [pending('p1'), pending('p2')]);
    await testApp.repository.pending.savePending(seeded.bank, pending('p1'));
    expect(await listPending()).toEqual(['p2']);

    expect(
      await testApp.repository.imports.importNew(seeded.bank, [
        pending('p1', { amount: -1400, date: '2026-12-16' }),
      ]),
    ).toEqual([]);
    expect(await inAccount()).toEqual([
      expect.objectContaining({
        id: settled.body.id,
        amount: -1400,
        date: '2026-12-16',
        categoryId: seeded.food,
      }),
    ]);
    await testApp.repository.imports.importNew(seeded.bank, [pending('p1', { amount: -1500 })]);
    expect(await inAccount()).toHaveProperty('[0].amount', -1400);
  });

  it('keeps a split as it is, and moves a transfer’s other side with it', async () => {
    await testApp.repository.pending.replacePending(seeded.bank, [
      pending('split'),
      pending('move', { amount: -2000 }),
    ]);
    const { body: split } = await settle('split');
    await testApp.call('PUT', `/transactions/${split.id}/splits`, {
      splits: [
        { amount: -1000, categoryId: seeded.food },
        { amount: -250, categoryId: seeded.food },
      ],
    });
    await testApp.call('PUT', `/pending/${seeded.bank}/move`, {
      categoryId: 'transfer',
      transferAccountId: seeded.cash,
    });
    const { body: move } = await settle('move');
    expect(move).toMatchObject({ categoryId: 'transfer', transferAccountId: seeded.cash });
    expect(await inAccount(seeded.cash)).toEqual([
      expect.objectContaining({ amount: 2000, date: '2026-12-15' }),
    ]);

    await testApp.repository.imports.importNew(seeded.bank, [
      pending('split', { amount: -1300, date: '2026-12-17' }),
      pending('move', { amount: -2100, date: '2026-12-17' }),
    ]);
    const after = await inAccount();
    expect(after.find((tx) => tx.id === split.id)).toMatchObject({
      amount: -1250,
      date: '2026-12-17',
      categoryId: SPLIT_CATEGORY_ID,
    });
    expect(after.find((tx) => tx.id === move.id)).toMatchObject({ amount: -2100 });
    expect(await inAccount(seeded.cash)).toEqual([
      expect.objectContaining({ amount: 2100, date: '2026-12-17' }),
    ]);
  });

  it('takes a category, or settling, that arrives once the bank has settled it', async () => {
    await testApp.repository.pending.replacePending(seeded.bank, [pending('p1')]);
    const { body: settled } = await settle('p1');
    expect(await settle('p1')).toMatchObject({ status: 200, body: { id: settled.id } });
    const chosen = await testApp.call('PUT', `/pending/${seeded.bank}/p1`, {
      categoryId: seeded.food,
      transferAccountId: null,
    });
    expect(chosen).toMatchObject({
      status: 200,
      body: { id: settled.id, categoryId: seeded.food, categoryByHand: true },
    });
    expect(await inAccount()).toHaveLength(1);
  });

  it('becomes the one typed in it was paired with', async () => {
    const typed = await testApp.call.body('POST', '/transactions/by-hand', {
      accountId: seeded.bank,
      date: '2026-12-14',
      amount: -1250,
      payee: 'Lunch',
      categoryId: seeded.food,
    });
    await testApp.repository.pending.replacePending(seeded.bank, [pending('p1')]);
    const { body: settled } = await settle('p1');
    expect(settled).toMatchObject({
      id: typed.id,
      payee: 'Lunch',
      categoryId: seeded.food,
      awaitingBank: false,
      source: 'bank',
    });
    expect(await listPending()).toEqual([]);
    expect(await inAccount()).toHaveLength(1);
  });

  it('stays gone once deleted, and says when there’s no such payment', async () => {
    await testApp.repository.pending.replacePending(seeded.bank, [pending('p1')]);
    const { body: settled } = await settle('p1');
    await testApp.call('DELETE', `/transactions/${settled.id}`);
    await testApp.repository.pending.replacePending(seeded.bank, [pending('p1')]);
    expect(await listPending()).toEqual([]);
    expect(await settle('p1')).toHaveProperty('status', 404);
    expect(await settle('p1', seeded.cash)).toHaveProperty('status', 404);
  });
});

const linkedFreshApp = async () => {
  Object.assign(testApp, await createTestApp());
  const started = await testApp.call('POST', '/bank/links', {
    redirectOrigin: 'http://localhost:5173',
  });
  const url = new URL(started.body.link);
  const { headers } = await testApp.monzoMock.request(`${url.pathname}${url.search}`);
  const callback = new URL(headers.get('location') as string);
  const reference = callback.searchParams.get('state') as string;
  const code = callback.searchParams.get('code');
  await testApp.call('POST', `/bank/links/${reference}/complete`, { code });
  const { accountIds } = await testApp.call.body('POST', `/bank/links/${reference}/complete`, {
    code,
  });
  const accountId = accountIds[0];
  return accountId;
};

describe('settling by hand with Monzo', () => {
  it('doesn’t list it as pending again, nor bring it in twice once Monzo settles it', async () => {
    const accountId = await linkedFreshApp();
    await testApp.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '-4.50', name: 'Deli', pending: true }),
    });
    await testApp.call('POST', `/accounts/${String(accountId)}/sync`);
    const pending = await testApp.call.body('GET', '/pending');
    const deli = pending.find((payment) => payment.payee === 'Deli');
    await settle(deli!.importId, accountId);

    const delis = async () => {
      const { items } = await testApp.call.body(
        'GET',
        `/transactions?accountId=${String(accountId)}`,
      );
      return items.filter((tx) => tx.payee === 'Deli');
    };
    await testApp.call('POST', `/accounts/${String(accountId)}/sync`);
    const updatedPending = await testApp.call.body('GET', '/pending');
    expect(updatedPending.map((payment) => payment.payee)).not.toContain('Deli');
    expect(await delis()).toHaveLength(1);
    await testApp.monzoMock.request('/mock/settle', { method: 'POST' });
    await testApp.call('POST', `/accounts/${String(accountId)}/sync`);
    expect(await delis()).toEqual([expect.objectContaining({ amount: -450 })]);
  });
});

describe('a pending payment that is a transfer', () => {
  it('has the payee transfers have, and settles with its own name kept', async () => {
    await testApp.repository.pending.replacePending(seeded.bank, [
      pending('move', { payee: 'ATM' }),
    ]);
    const chosen = await testApp.call('PUT', `/pending/${seeded.bank}/move`, {
      categoryId: 'transfer',
      transferAccountId: seeded.cash,
    });
    expect(chosen.body).toMatchObject({ payee: 'Transfer', originalPayee: 'ATM' });
    expect(await testApp.call.body('GET', '/pending')).toEqual([
      expect.objectContaining({ payee: 'Transfer', originalPayee: 'ATM' }),
    ]);
    const { body: settled } = await settle('move');
    expect(settled).toMatchObject({ payee: 'Transfer', originalPayee: 'ATM' });
    expect(
      await testApp.call.body('PATCH', `/transactions/${settled.id}`, { categoryId: seeded.food }),
    ).toHaveProperty('payee', 'ATM');
  });
});
