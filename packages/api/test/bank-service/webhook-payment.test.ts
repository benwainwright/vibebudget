import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { queryOf } from '#test/support/query-of.ts';
import { link, monzoApp, pot, seeded, send } from '#test/support/webhooks-fixtures.ts';

const snacksRule = async () => {
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Everyday' });
  const { id: snacks } = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Snacks' });
  const { id: treats } = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Treats' });
  await monzoApp.call('POST', '/rules', {
    name: 'Londis',
    query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'londis' }]),
    categoryId: snacks,
  });
  return { snacks, treats };
};

const inLedger = async (accountId: string, payee: string) => {
  const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
  return items.filter((item) => item.payee === payee);
};

const accounts = async () => (await monzoApp.call.body('GET', '/accounts')) as { id: string; name: string; balance: number }[];

const waiting = async () => ((await monzoApp.call.body('GET', '/transactions/awaiting')) as { id: string }[]).map((row) => row.id);

describe('Monzo webhooks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('records a transaction from what Monzo sends, pending until it settles, without asking Monzo', async () => {
    const accountId = await link();
    const { snacks, treats } = await snacksRule();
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

    expect(await send({ type: 'transaction.created', data: londis }, '/api/webhooks/monzo/wrong')).toHaveProperty('status', 403);

    expect(await event('transaction.created', {})).toHaveProperty('status', 200);
    const [waiting] = await inLedger(accountId, 'Londis');
    expect(waiting).toMatchObject({ amount: -129, categoryId: snacks, pending: true });
    expect(seeded.logs).toContain(
      `[webhook] Recorded as pending {"account":"${accountId}","monzoAccount":"acc_mock_monzo","transaction":"tx_londis","amount":-129,"settled":false,"imported":1}`,
    );
    await monzoApp.call('PATCH', `/transactions/${waiting!.id}`, { categoryId: treats });
    await event('transaction.updated', { amount: -150 });
    expect(await inLedger(accountId, 'Londis')).toMatchObject([{ id: waiting!.id, amount: -150, categoryId: treats, pending: true }]);
    const settled = await event('transaction.updated', { amount: -160, settled: '2026-12-15T09:00:00Z' });
    expect(await settled.json()).toEqual({ imported: 0 });
    const [paid] = await inLedger(accountId, 'Londis');
    expect(paid).toMatchObject({ id: waiting!.id, amount: -160, categoryId: treats });
    expect(paid).not.toHaveProperty('pending');
    expect(seeded.logs).toContainEqual<unknown>(expect.stringMatching(/^\[webhook\] Recorded in the ledger .*"transaction":"tx_londis"/));
    expect(fetches).not.toHaveBeenCalled();
  });

  it('forgets a pending payment that’s then declined or comes to nothing, and one typed in for it waits again', async () => {
    const accountId = await link();
    const hold = { account_id: 'acc_mock_monzo', amount: -3000, created: '2026-12-14T09:00:00Z', description: 'PETROL', settled: '' };
    for (const [id, change] of [
      ['tx_declined', { decline_reason: 'OTHER' }],
      ['tx_released', { amount: 0 }],
    ] as const) {
      const typed = await monzoApp.call.body('POST', '/transactions/by-hand', {
        accountId,
        date: '2026-12-14',
        amount: -3000,
        payee: 'Petrol',
        categoryId: null,
      });
      await send({ type: 'transaction.created', data: { ...hold, id } });
      expect(await inLedger(accountId, 'Petrol')).toMatchObject([{ id: typed.id, pending: true }]);
      expect(await waiting()).toEqual([]);
      await send({ type: 'transaction.updated', data: { ...hold, id, ...change } });
      expect(await waiting()).toEqual([typed.id]);
      await monzoApp.call('DELETE', `/transactions/${typed.id}`);
    }
  });

  it('records money moved to or from a pot as a transfer to or from its account', async () => {
    const accountId = await link();
    const accountsResult = await accounts();
    const holiday = accountsResult.find((account) => account.name === 'Holiday') as { id: string; balance: number };
    const move = {
      account_id: 'acc_mock_monzo',
      id: 'tx_move',
      amount: -2000,
      created: '2026-12-14T10:00:00Z',
      settled: '2026-12-14T10:00:00Z',
    };
    const sendResult = await send({ type: 'transaction.created', data: { ...move, ...pot('pot_mock_holiday') } });
    expect(await sendResult.json()).toEqual({
      imported: 1,
    });
    const updatedAccountsResult = await accounts();
    expect(updatedAccountsResult.find((account) => account.id === holiday.id)?.balance).toBe(holiday.balance + 2000);
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
    const [side] = items;
    expect(side).toMatchObject({
      payee: 'Transfer',
      originalPayee: 'Holiday',
      amount: -2000,
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: holiday.id,
    });

    const pending = { ...move, id: 'tx_waiting', amount: 1500, settled: '', ...pot('pot_mock_holiday') };
    const updatedSendResult = await send({ type: 'transaction.created', data: pending });
    expect(await updatedSendResult.json()).toEqual({ imported: 1 });
    const laterAccountsResult = await accounts();
    expect(laterAccountsResult.find((account) => account.id === holiday.id)?.balance).toBe(holiday.balance + 500);

    const laterSendResult = await send({ type: 'transaction.created', data: { ...move, id: 'tx_new', ...pot('pot_new') } });
    expect(await laterSendResult.json()).toEqual({
      ignored: true,
    });
    expect(seeded.logs).toContainEqual<unknown>(
      expect.stringMatching(/^\[webhook\] Ignored: money moved to or from a pot the app doesn’t have yet/),
    );
  });
});
