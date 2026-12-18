import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;
let bank: string;
let food: string;

const HEADER =
  'Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description';
const line = (id: string, date: string, type: string, name: string, amount: string) =>
  `${id},${date},12:00:00,${type},${name},,,${amount},GBP,${amount},GBP,,,,`;

beforeEach(async () => {
  t = await createTestApp();
  await t.repository.createBankLink({
    id: 'link',
    provider: 'monzo',
    requisitionId: 'req',
    institutionId: 'monzo',
    institutionName: 'Monzo',
    status: 'linked',
    historyDays: 90,
    accessExpiresAt: '2027-03-14T12:00:00.000Z',
  });
  bank = await t.repository.createLinkedAccount({ name: 'Current', currency: 'GBP', bankLinkId: 'link', externalId: 'ext' });
  const group = (await t.call('POST', '/groups', { name: 'Everyday' })).body;
  food = (await t.call('POST', '/categories', { groupId: group.id, name: 'Food' })).body.id;
});
afterEach(async () => {
  await t.close();
});

const send = async (text: string, gzip = false) => {
  const response = await t.app.request(`/api/accounts/${bank}/statement`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await login()}`, 'content-type': gzip ? 'application/gzip' : 'text/csv' },
    body: gzip ? gzipSync(text) : text,
  });
  return { status: response.status, body: (await response.json()) as any };
};

const login = async () =>
  (
    (await (
      await t.app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: 'secret' }),
      })
    ).json()) as { token: string }
  ).token;

describe('filling gaps from a bank’s export', () => {
  it('adds what the app is missing and keeps the balance matching the bank’s', async () => {
    // The first sync: a starting balance so the account matched the bank, which had £100.
    await t.repository.importTransactions(bank, [
      { importId: 'starting-balance', date: '2026-01-01', amount: 10_500, payee: 'Starting balance', memo: '', categoryId: 'income' },
      { importId: 'tx_kept', date: '2026-01-02', amount: -500, payee: 'Tesco', memo: '', categoryId: food },
      { importId: 'tx_gone', date: '2026-01-03', amount: -700, payee: 'Gym', memo: '' },
    ]);
    const gone = (await t.call('GET', `/transactions?accountId=${bank}`)).body.items.find((row: any) => row.payee === 'Gym');
    await t.call('DELETE', `/transactions/${gone.id}`);
    await t.repository.savePending(bank, { importId: 'tx_pending', date: '2026-12-13', amount: -300, payee: 'Cafe', memo: '' });
    // The bank says £80: the Uber charge never came in.
    await t.repository.markSynced(bank, '2026-12-14T12:00:00.000Z', 8_000);
    const csv = [
      HEADER,
      line('tx_kept', '02/01/2026', 'Card payment', 'Tesco', '-5.00'),
      line('tx_gone', '03/01/2026', 'Direct Debit', 'Gym', '-7.00'),
      line('tx_uber', '24/10/2026', 'Card payment', 'Tesco', '-12.20'),
      line('tx_old', '15/06/2025', 'Card payment', 'Amazon', '-30.00'),
      line('tx_pot', '04/01/2026', 'Pot transfer', 'Savings Pot', '-25.00'),
      line('tx_check', '05/01/2026', 'Card payment', 'Hotel', '0.00'),
      line('tx_pending', '13/12/2026', 'Card payment', 'Cafe', '-3.00'),
    ].join('\n');
    const result = await send(csv);
    expect(result).toEqual({
      status: 200,
      body: { added: 2, addedTotal: -4220, deleted: 1, potMoves: 1, startingBalanceChange: 2220, balance: 8_000 },
    });
    const items = (await t.call('GET', `/transactions?accountId=${bank}`)).body.items;
    // Payee memory chose Tesco's category.
    expect(items.find((row: any) => row.amount === -1220)).toMatchObject({ payee: 'Tesco', categoryId: food, date: '2026-10-24' });
    expect(items.find((row: any) => row.payee === 'Starting balance').amount).toBe(12_720);
    // Again, nothing more to add.
    expect((await send(csv, true)).body).toMatchObject({ added: 0, addedTotal: 0, startingBalanceChange: 0 });
  });

  it('leaves the starting balance be when the bank hasn’t given a balance, and refuses what isn’t an export', async () => {
    const csv = [HEADER, line('tx_1', '02/01/2026', 'Card payment', 'Tesco', '-5.00')].join('\n');
    expect((await send(csv)).body).toEqual({
      added: 1,
      addedTotal: -500,
      deleted: 0,
      potMoves: 0,
      startingBalanceChange: 0,
      balance: -500,
    });
    expect(await send('Date,Amount\n1/1/2026,5')).toEqual({
      status: 400,
      body: { error: 'That isn’t a Monzo export. In the Monzo app, export your transactions as a CSV file.' },
    });
    expect((await send('not gzip')).status).toBe(400);
    const response = await t.app.request(`/api/accounts/${bank}/statement`, {
      method: 'POST',
      headers: { authorization: `Bearer ${await login()}`, 'content-type': 'application/gzip' },
      body: 'not gzip',
    });
    expect(response.status).toBe(400);
    expect((await t.call('POST', '/accounts/nope/statement')).status).toBe(404);
  });
});
