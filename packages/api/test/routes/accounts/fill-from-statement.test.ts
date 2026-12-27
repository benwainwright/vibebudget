import { gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { perTest } from '#test/support/per-test.ts';
import type { BodyOf } from '#test/support/response-types.ts';
import { createTestApp } from '#test/support/test-app.ts';

const HEADER =
  'Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description';
const line = ({
  id,
  date,
  type,
  name,
  amount,
}: {
  id: string;
  date: string;
  type: string;
  name: string;
  amount: string;
}) => `${id},${date},12:00:00,${type},${name},,,${amount},GBP,${amount},GBP,,,,`;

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
  const group = await testApp.call.body('POST', '/groups', { name: 'Everyday' });
  const category = await testApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Food',
  });
  const food = category.id;
  const syncAccount = vi
    .spyOn(testApp.bank, 'syncAccount')
    .mockImplementation((accountId) => Promise.resolve({ accountId, imported: 0 }));
  return { bank, food, syncAccount };
});

const send = async ({
  text,
  gzip = false,
  query = '',
}: {
  text: string;
  gzip?: boolean;
  query?: string;
}) => {
  const response = await testApp.app.request(`/api/accounts/${seeded.bank}/statement${query}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${testApp.call.token}`,
      'content-type': gzip ? 'application/gzip' : 'text/csv',
    },
    body: gzip ? gzipSync(text) : text,
  });
  return {
    status: response.status,
    body: (await response.json()) as BodyOf<'POST', '/accounts/one/statement'>,
  };
};

describe('filling gaps from a bank’s export', () => {
  it('adds what the app is missing and keeps the balance matching the bank’s', async () => {
    await testApp.repository.imports.importTransactions(seeded.bank, [
      {
        importId: 'starting-balance',
        date: '2026-01-01',
        amount: 10_500,
        payee: 'Starting balance',
        memo: '',
        categoryId: 'income',
      },
      {
        importId: 'tx_kept',
        date: '2026-01-02',
        amount: -500,
        payee: 'Tesco',
        memo: '',
        categoryId: seeded.food,
      },
      { importId: 'tx_gone', date: '2026-01-03', amount: -700, payee: 'Gym', memo: '' },
    ]);
    const { items: updatedItems } = await testApp.call.body(
      'GET',
      `/transactions?accountId=${seeded.bank}`,
    );
    const gone = updatedItems.find((row) => row.payee === 'Gym');
    await testApp.call('DELETE', `/transactions/${gone!.id}`);
    await testApp.repository.pending.savePending(seeded.bank, {
      importId: 'tx_pending',
      date: '2026-12-13',
      amount: -300,
      payee: 'Cafe',
      memo: '',
    });
    await testApp.repository.bankLinks.markSynced({
      accountId: seeded.bank,
      at: '2026-12-14T12:00:00.000Z',
      bankBalance: 8000,
    });
    const csv = [
      HEADER,
      line({
        id: 'tx_kept',
        date: '02/01/2026',
        type: 'Card payment',
        name: 'Tesco',
        amount: '-5.00',
      }),
      line({
        id: 'tx_gone',
        date: '03/01/2026',
        type: 'Direct Debit',
        name: 'Gym',
        amount: '-7.00',
      }),
      line({
        id: 'tx_uber',
        date: '24/10/2026',
        type: 'Card payment',
        name: 'Tesco',
        amount: '-12.20',
      }),
      line({
        id: 'tx_old',
        date: '15/06/2025',
        type: 'Card payment',
        name: 'Amazon',
        amount: '-30.00',
      }),
      line({
        id: 'tx_pot',
        date: '04/01/2026',
        type: 'Pot transfer',
        name: 'Savings Pot',
        amount: '-25.00',
      }),
      line({
        id: 'tx_check',
        date: '05/01/2026',
        type: 'Card payment',
        name: 'Hotel',
        amount: '0.00',
      }),
      line({
        id: 'tx_pending',
        date: '13/12/2026',
        type: 'Card payment',
        name: 'Cafe',
        amount: '-3.00',
      }),
      line({
        id: 'tx_recent',
        date: '01/12/2026',
        type: 'Card payment',
        name: 'Aldi',
        amount: '-1.95',
      }),
    ].join('\n');
    const result = await send({ text: csv });
    expect(result).toEqual({
      status: 200,
      body: {
        added: 2,
        addedTotal: -4220,
        deleted: 1,
        potMovesAdded: 0,
        potMoves: 1,
        startingBalanceChange: 2220,
        balance: 8000,
      },
    });
    const { items } = await testApp.call.body('GET', `/transactions?accountId=${seeded.bank}`);
    expect(items.find((row) => row.amount === -1220)).toMatchObject({
      payee: 'Tesco',
      categoryId: seeded.food,
      date: '2026-10-24',
    });
    expect(items.find((row) => row.payee === 'Starting balance')!.amount).toBe(12_720);
    const { body } = await send({ text: csv, gzip: true });
    expect(body).toMatchObject({ added: 0, addedTotal: 0, startingBalanceChange: 0 });
  });

  it('syncs first, so it matches the bank’s balance as it is now, not as it was at the last sync', async () => {
    await testApp.repository.imports.importTransactions(seeded.bank, [
      {
        importId: 'starting-balance',
        date: '2026-01-01',
        amount: 10_000,
        payee: 'Starting balance',
        memo: '',
        categoryId: 'income',
      },
    ]);
    await testApp.repository.bankLinks.markSynced({
      accountId: seeded.bank,
      at: '2026-12-14T09:00:00.000Z',
      bankBalance: 10_000,
    });
    seeded.syncAccount.mockImplementationOnce(async (accountId) => {
      await testApp.repository.imports.importTransactions(seeded.bank, [
        {
          importId: 'tx_zara',
          date: '2026-12-14',
          amount: -6000,
          payee: 'Zara',
          memo: '',
          categoryId: seeded.food,
        },
      ]);
      await testApp.repository.bankLinks.markSynced({
        accountId: seeded.bank,
        at: '2026-12-14T12:00:00.000Z',
        bankBalance: 4000,
      });
      return { accountId, imported: 1 };
    });
    const result = await send({
      text: [
        HEADER,
        line({
          id: 'tx_zara',
          date: '14/12/2026',
          type: 'Card payment',
          name: 'Zara',
          amount: '-60.00',
        }),
      ].join('\n'),
    });
    expect(result.body).toMatchObject({ added: 0, startingBalanceChange: 0, balance: 4000 });
    expect(seeded.syncAccount).toHaveBeenCalledWith(seeded.bank);
  });

  it('adds earlier pot moves as transfers to a closed account, changing neither the balance nor the budget', async () => {
    await testApp.repository.imports.importTransactions(seeded.bank, [
      {
        importId: 'starting-balance',
        date: '2026-01-01',
        amount: 7000,
        payee: 'Starting balance',
        memo: '',
        categoryId: 'income',
      },
      {
        importId: 'tx_shop',
        date: '2026-01-02',
        amount: -1000,
        payee: 'Tesco',
        memo: '',
        categoryId: seeded.food,
      },
    ]);
    await testApp.repository.bankLinks.markSynced({
      accountId: seeded.bank,
      at: '2026-12-14T12:00:00.000Z',
      bankBalance: 6000,
    });
    const readyToAssign = async (month: string) => {
      const { readyToAssign } = await testApp.call.body('GET', `/budget/${month}`);
      return readyToAssign;
    };
    const before = [await readyToAssign('2026-01'), await readyToAssign('2026-12')];
    const csv = [
      HEADER,
      line({
        id: 'tx_shop',
        date: '02/01/2026',
        type: 'Card payment',
        name: 'Tesco',
        amount: '-10.00',
      }),
      line({
        id: 'tx_in',
        date: '03/01/2026',
        type: 'Pot transfer',
        name: 'Holiday Pot',
        amount: '-30.00',
      }),
      line({
        id: 'tx_out',
        date: '20/03/2026',
        type: 'Pot transfer',
        name: 'Holiday Pot',
        amount: '20.00',
      }),
    ].join('\n');
    expect(await send({ text: csv, gzip: false, query: '?potMoves=true' })).toHaveProperty('body', {
      added: 0,
      addedTotal: 0,
      deleted: 0,
      potMovesAdded: 2,
      potMoves: 0,
      startingBalanceChange: 1000,
      balance: 6000,
    });
    const accounts = await testApp.call.body('GET', '/accounts');
    const history = accounts.find((account) => account.name === 'Current: earlier pot moves');
    expect(history).toMatchObject({ balance: 0, closed: true, hidden: true, onBudget: true });
    const { items } = await testApp.call.body(
      'GET',
      `/transactions?accountId=${seeded.bank}&sort=date&order=asc`,
    );
    expect(items.map((row) => [row.date, row.amount, row.balance])).toEqual([
      ['2026-01-01', 8000, 8000],
      ['2026-01-02', -1000, 7000],
      ['2026-01-03', -3000, 4000],
      ['2026-03-20', 2000, 6000],
    ]);
    expect(items[2]).toMatchObject({
      payee: 'Transfer',
      originalPayee: 'Holiday Pot',
      transferAccountId: history!.id,
    });
    expect([await readyToAssign('2026-01'), await readyToAssign('2026-12')]).toEqual(before);
    const { body } = await send({ text: csv, gzip: false, query: '?potMoves=true' });
    expect(body).toMatchObject({
      potMovesAdded: 0,
      startingBalanceChange: 0,
    });
    const more = [
      HEADER,
      line({
        id: 'tx_more',
        date: '01/04/2026',
        type: 'Pot transfer',
        name: 'Holiday Pot',
        amount: '-1.00',
      }),
    ].join('\n');
    const { body: updatedBody } = await send({ text: more, gzip: false, query: '?potMoves=true' });
    expect(updatedBody).toMatchObject({
      potMovesAdded: 1,
      startingBalanceChange: 100,
      balance: 6000,
    });
    const updatedAccounts = await testApp.call.body('GET', '/accounts');
    expect(
      updatedAccounts.filter((account) => account.name === 'Current: earlier pot moves'),
    ).toEqual([expect.objectContaining({ balance: 0 })]);
  });

  it('leaves the starting balance be when the bank hasn’t given a balance, and refuses what isn’t an export', async () => {
    const csv = [
      HEADER,
      line({
        id: 'tx_1',
        date: '02/01/2026',
        type: 'Card payment',
        name: 'Tesco',
        amount: '-5.00',
      }),
    ].join('\n');
    expect(await send({ text: csv })).toHaveProperty('body', {
      added: 1,
      addedTotal: -500,
      deleted: 0,
      potMovesAdded: 0,
      potMoves: 0,
      startingBalanceChange: 0,
      balance: -500,
    });
    expect(await send({ text: 'Date,Amount\n1/1/2026,5' })).toEqual({
      status: 400,
      body: {
        error:
          'That isn’t a Monzo export. In the Monzo app, export your transactions as a CSV file.',
      },
    });
    expect(await send({ text: 'not gzip' })).toHaveProperty('status', 400);
    const response = await testApp.app.request(`/api/accounts/${seeded.bank}/statement`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${testApp.call.token}`,
        'content-type': 'application/gzip',
      },
      body: 'not gzip',
    });
    expect(response.status).toBe(400);
    const missing = await testApp.app.request('/api/accounts/nope/statement', {
      method: 'POST',
      headers: { authorization: `Bearer ${testApp.call.token}`, 'content-type': 'text/csv' },
      body: HEADER,
    });
    expect(missing.status).toBe(404);
  });
});
