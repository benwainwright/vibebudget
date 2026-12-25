import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  await t.repository.bankLinks.createBankLink({
    id: 'link',
    externalId: 'user',
    status: 'linked',
    historyDays: 90,
    accessExpiresAt: '2027-03-14T12:00:00.000Z',
  });
  bank = await t.repository.bankLinks.createLinkedAccount({ name: 'Current', currency: 'GBP', bankLinkId: 'link', externalId: 'ext' });
  const group = (await t.call('POST', '/groups', { name: 'Everyday' })).body;
  food = (await t.call('POST', '/categories', { groupId: group.id, name: 'Food' })).body.id;
  // The mock Monzo has no account behind this link: syncing first changes nothing.
  vi.spyOn(t.bank, 'syncAccount').mockImplementation(async (accountId) => ({ accountId, imported: 0 }));
});
afterEach(async () => {
  await t.close();
});

const send = async (text: string, gzip = false, query = '') => {
  const response = await t.app.request(`/api/accounts/${bank}/statement${query}`, {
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
    await t.repository.imports.importTransactions(bank, [
      { importId: 'starting-balance', date: '2026-01-01', amount: 10_500, payee: 'Starting balance', memo: '', categoryId: 'income' },
      { importId: 'tx_kept', date: '2026-01-02', amount: -500, payee: 'Tesco', memo: '', categoryId: food },
      { importId: 'tx_gone', date: '2026-01-03', amount: -700, payee: 'Gym', memo: '' },
    ]);
    const gone = (await t.call('GET', `/transactions?accountId=${bank}`)).body.items.find((row: any) => row.payee === 'Gym');
    await t.call('DELETE', `/transactions/${String(gone.id)}`);
    await t.repository.pending.savePending(bank, { importId: 'tx_pending', date: '2026-12-13', amount: -300, payee: 'Cafe', memo: '' });
    // The bank says £80: the Uber charge never came in.
    await t.repository.bankLinks.markSynced(bank, '2026-12-14T12:00:00.000Z', 8_000);
    const csv = [
      HEADER,
      line('tx_kept', '02/01/2026', 'Card payment', 'Tesco', '-5.00'),
      line('tx_gone', '03/01/2026', 'Direct Debit', 'Gym', '-7.00'),
      line('tx_uber', '24/10/2026', 'Card payment', 'Tesco', '-12.20'),
      line('tx_old', '15/06/2025', 'Card payment', 'Amazon', '-30.00'),
      line('tx_pot', '04/01/2026', 'Pot transfer', 'Savings Pot', '-25.00'),
      line('tx_check', '05/01/2026', 'Card payment', 'Hotel', '0.00'),
      line('tx_pending', '13/12/2026', 'Card payment', 'Cafe', '-3.00'),
      // Recent enough to be pending at the bank still: syncing brings it in.
      line('tx_recent', '01/12/2026', 'Card payment', 'Aldi', '-1.95'),
    ].join('\n');
    const result = await send(csv);
    expect(result).toEqual({
      status: 200,
      body: { added: 2, addedTotal: -4220, deleted: 1, potMovesAdded: 0, potMoves: 1, startingBalanceChange: 2220, balance: 8_000 },
    });
    const items = (await t.call('GET', `/transactions?accountId=${bank}`)).body.items;
    // Payee memory chose Tesco's category.
    expect(items.find((row: any) => row.amount === -1220)).toMatchObject({ payee: 'Tesco', categoryId: food, date: '2026-10-24' });
    expect(items.find((row: any) => row.payee === 'Starting balance').amount).toBe(12_720);
    // Again, nothing more to add.
    expect((await send(csv, true)).body).toMatchObject({ added: 0, addedTotal: 0, startingBalanceChange: 0 });
  });

  it('syncs first, so it matches the bank’s balance as it is now, not as it was at the last sync', async () => {
    await t.repository.imports.importTransactions(bank, [
      { importId: 'starting-balance', date: '2026-01-01', amount: 10_000, payee: 'Starting balance', memo: '', categoryId: 'income' },
    ]);
    await t.repository.bankLinks.markSynced(bank, '2026-12-14T09:00:00.000Z', 10_000);
    // Since that sync, £60 went on clothes, and Monzo's balance says so.
    vi.mocked(t.bank.syncAccount).mockImplementationOnce(async (accountId) => {
      await t.repository.imports.importTransactions(bank, [
        { importId: 'tx_zara', date: '2026-12-14', amount: -6_000, payee: 'Zara', memo: '', categoryId: food },
      ]);
      await t.repository.bankLinks.markSynced(bank, '2026-12-14T12:00:00.000Z', 4_000);
      return { accountId, imported: 1 };
    });
    const result = await send([HEADER, line('tx_zara', '14/12/2026', 'Card payment', 'Zara', '-60.00')].join('\n'));
    expect(result.body).toMatchObject({ added: 0, startingBalanceChange: 0, balance: 4_000 });
    expect(t.bank.syncAccount).toHaveBeenCalledWith(bank);
  });

  it('adds earlier pot moves as transfers to a closed account, changing neither the balance nor the budget', async () => {
    await t.repository.imports.importTransactions(bank, [
      { importId: 'starting-balance', date: '2026-01-01', amount: 7_000, payee: 'Starting balance', memo: '', categoryId: 'income' },
      { importId: 'tx_shop', date: '2026-01-02', amount: -1_000, payee: 'Tesco', memo: '', categoryId: food },
    ]);
    await t.repository.bankLinks.markSynced(bank, '2026-12-14T12:00:00.000Z', 6_000);
    const readyToAssign = async (month: string) => (await t.call('GET', `/budget/${month}`)).body.readyToAssign;
    const before = [await readyToAssign('2026-01'), await readyToAssign('2026-12')];
    const csv = [
      HEADER,
      line('tx_shop', '02/01/2026', 'Card payment', 'Tesco', '-10.00'),
      line('tx_in', '03/01/2026', 'Pot transfer', 'Holiday Pot', '-30.00'),
      line('tx_out', '20/03/2026', 'Pot transfer', 'Holiday Pot', '20.00'),
    ].join('\n');
    expect((await send(csv, false, '?potMoves=true')).body).toEqual({
      added: 0,
      addedTotal: 0,
      deleted: 0,
      potMovesAdded: 2,
      potMoves: 0,
      startingBalanceChange: 1_000,
      balance: 6_000,
    });
    const accounts = (await t.call('GET', '/accounts')).body;
    const history = accounts.find((account: any) => account.name === 'Current: earlier pot moves');
    expect(history).toMatchObject({ balance: 0, closed: true, hidden: true, onBudget: true });
    // The running balance dips while the money is in the pot.
    const items = (await t.call('GET', `/transactions?accountId=${bank}&sort=date&order=asc`)).body.items;
    expect(items.map((row: any) => [row.date, row.amount, row.balance])).toEqual([
      ['2026-01-01', 8_000, 8_000],
      ['2026-01-02', -1_000, 7_000],
      ['2026-01-03', -3_000, 4_000],
      ['2026-03-20', 2_000, 6_000],
    ]);
    expect(items[2]).toMatchObject({ payee: 'Transfer', originalPayee: 'Holiday Pot', transferAccountId: history.id });
    expect([await readyToAssign('2026-01'), await readyToAssign('2026-12')]).toEqual(before);
    // Again: nothing more, and the same account.
    expect((await send(csv, false, '?potMoves=true')).body).toMatchObject({ potMovesAdded: 0, startingBalanceChange: 0 });
    const more = [HEADER, line('tx_more', '01/04/2026', 'Pot transfer', 'Holiday Pot', '-1.00')].join('\n');
    expect((await send(more, false, '?potMoves=true')).body).toMatchObject({
      potMovesAdded: 1,
      startingBalanceChange: 100,
      balance: 6_000,
    });
    expect((await t.call('GET', '/accounts')).body.filter((account: any) => account.name === 'Current: earlier pot moves')).toEqual([
      expect.objectContaining({ balance: 0 }),
    ]);
  });

  it('leaves the starting balance be when the bank hasn’t given a balance, and refuses what isn’t an export', async () => {
    const csv = [HEADER, line('tx_1', '02/01/2026', 'Card payment', 'Tesco', '-5.00')].join('\n');
    expect((await send(csv)).body).toEqual({
      added: 1,
      addedTotal: -500,
      deleted: 0,
      potMovesAdded: 0,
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
    const missing = await t.app.request('/api/accounts/nope/statement', {
      method: 'POST',
      headers: { authorization: `Bearer ${await login()}`, 'content-type': 'text/csv' },
      body: HEADER,
    });
    expect(missing.status).toBe(404);
  });
});
