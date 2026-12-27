import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { queryOf } from '#test/support/query-of.ts';
import { link, monzoApp, pot, seeded, send } from '#test/support/webhooks-fixtures.ts';

const snacksRule = async () => {
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Everyday' });
  const { id: snacks } = await monzoApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Snacks',
  });
  const { id: treats } = await monzoApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Treats',
  });
  await monzoApp.call('POST', '/rules', {
    name: 'Londis',
    query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'londis' }]),
    categoryId: snacks,
  });
  return { snacks, treats };
};

const chosenWhilePending = async ({
  accountId,
  treats,
  event,
  pending,
}: {
  accountId: string;
  treats: string;
  event: (type: string, data?: Record<string, unknown>) => Response | Promise<Response>;
  pending: () => Promise<
    {
      importId: string;
      payee: string;
      amount: number;
      categoryId: string | null;
      transferAccountId: string | null;
    }[]
  >;
}) => {
  await monzoApp.call('PUT', `/pending/${accountId}/tx_londis`, {
    categoryId: treats,
    transferAccountId: null,
  });
  await event('transaction.updated', { amount: -150 });
  const updatedPendingResult = await pending();
  expect(updatedPendingResult.find((row) => row.importId === 'tx_londis')).toMatchObject({
    amount: -150,
    categoryId: treats,
  });
};

const settledOnce = async ({
  event,
  ledger,
  treats,
  pending,
}: {
  event: (type: string, data?: Record<string, unknown>) => Response | Promise<Response>;
  ledger: () => Promise<{ payee: string; amount: number; categoryId: string | null }[]>;
  treats: string;
  pending: () => Promise<
    {
      importId: string;
      payee: string;
      amount: number;
      categoryId: string | null;
      transferAccountId: string | null;
    }[]
  >;
}) => {
  const eventResult = await event('transaction.updated', {
    amount: -150,
    settled: '2026-12-15T09:00:00Z',
  });
  expect(await eventResult.json()).toEqual({ imported: 1 });
  const updatedEventResult = await event('transaction.updated', {
    amount: -150,
    settled: '2026-12-15T09:00:00Z',
  });
  expect(await updatedEventResult.json()).toEqual({ imported: 0 });
  expect(await ledger()).toEqual([expect.objectContaining({ amount: -150, categoryId: treats })]);
  const laterPendingResult = await pending();
  expect(laterPendingResult.map((row) => row.importId)).not.toContain('tx_londis');
  expect(seeded.logs).toContainEqual(
    expect.stringMatching(
      /^\[webhook\] Recorded in the ledger .*"transaction":"tx_londis".*"imported":1/,
    ),
  );
};

const savedByHand = async ({
  accountId,
  pending,
}: {
  accountId: string;
  pending: () => Promise<
    {
      importId: string;
      payee: string;
      amount: number;
      categoryId: string | null;
      transferAccountId: string | null;
    }[]
  >;
}) => {
  await monzoApp.repository.pending.savePending(accountId, {
    importId: 'tx_move',
    date: '2026-12-14',
    amount: -500,
    payee: 'Savings',
    memo: '',
    categoryId: TRANSFER_CATEGORY_ID,
    transferAccountId: accountId,
  });
  const latestPendingResult = await pending();
  expect(latestPendingResult.find((row) => row.importId === 'tx_move')).toMatchObject({
    transferAccountId: accountId,
  });
  await monzoApp.repository.pending.savePending(accountId, {
    importId: 'tx_bare',
    date: '2026-12-14',
    amount: -100,
    payee: 'Shop',
    memo: '',
  });
  const finalPendingResult = await pending();
  expect(finalPendingResult.find((row) => row.importId === 'tx_bare')).toMatchObject({
    categoryId: null,
    transferAccountId: null,
  });
};

describe('Monzo webhooks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('records a transaction from what Monzo sends, pending until it settles, without asking Monzo', async () => {
    const accountId = await link();
    const pending = async () =>
      (await monzoApp.call.body('GET', `/pending?accountId=${accountId}`)) as {
        importId: string;
        payee: string;
        amount: number;
        categoryId: string | null;
        transferAccountId: string | null;
      }[];
    const ledger = async () => {
      const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
      return (
        items as {
          payee: string;
          amount: number;
          categoryId: string | null;
        }[]
      ).filter((item) => item.payee === 'Londis');
    };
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
    const event = (type: string, data: Record<string, unknown> = {}) =>
      send({ type, data: { ...londis, ...data } });

    expect(
      await send({ type: 'transaction.created', data: londis }, '/api/webhooks/monzo/wrong'),
    ).toHaveProperty('status', 403);

    expect(await event('transaction.created', {})).toHaveProperty('status', 200);
    const pendingResult = await pending();
    expect(pendingResult.find((row) => row.importId === 'tx_londis')).toMatchObject({
      payee: 'Londis',
      amount: -129,
      categoryId: snacks,
    });
    expect(seeded.logs).toContain(
      `[webhook] Recorded as pending {"account":"${accountId}","monzoAccount":"acc_mock_monzo","transaction":"tx_londis","amount":-129,"settled":false,"imported":0}`,
    );
    await chosenWhilePending({ accountId, treats, event, pending });
    await settledOnce({ event, ledger, treats, pending });
    expect(fetches).not.toHaveBeenCalled();
    await savedByHand({ accountId, pending });
  });

  it('forgets a pending payment that’s then declined or comes to nothing, and one typed in for it waits again', async () => {
    const accountId = await link();
    const hold = {
      account_id: 'acc_mock_monzo',
      amount: -3000,
      created: '2026-12-14T09:00:00Z',
      description: 'PETROL',
      settled: '',
    };
    const pending = async () =>
      (
        (await monzoApp.call.body('GET', `/pending?accountId=${accountId}`)) as {
          importId: string;
        }[]
      ).map((row) => row.importId);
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
      expect(await pending()).toContain(id);
      const waiting = async () =>
        ((await monzoApp.call.body('GET', '/transactions/awaiting')) as { id: string }[]).map(
          (row) => row.id,
        );
      expect(await waiting()).toEqual([]);
      await send({ type: 'transaction.updated', data: { ...hold, id, ...change } });
      expect(await pending()).not.toContain(id);
      expect(await waiting()).toEqual([typed.id]);
      await monzoApp.call('DELETE', `/transactions/${typed.id}`);
    }
  });

  it('records money moved to or from a pot as a transfer to or from its account', async () => {
    const accountId = await link();
    const accounts = async () =>
      (await monzoApp.call.body('GET', '/accounts')) as {
        id: string;
        name: string;
        balance: number;
      }[];
    const accountsResult = await accounts();
    const holiday = accountsResult.find((account) => account.name === 'Holiday') as {
      id: string;
      balance: number;
    };
    const move = {
      account_id: 'acc_mock_monzo',
      id: 'tx_move',
      amount: -2000,
      created: '2026-12-14T10:00:00Z',
      settled: '2026-12-14T10:00:00Z',
    };
    const sendResult = await send({
      type: 'transaction.created',
      data: { ...move, ...pot('pot_mock_holiday') },
    });
    expect(await sendResult.json()).toEqual({
      imported: 1,
    });
    const updatedAccountsResult = await accounts();
    expect(updatedAccountsResult.find((account) => account.id === holiday.id)?.balance).toBe(
      holiday.balance + 2000,
    );
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
    const [side] = items;
    expect(side).toMatchObject({
      payee: 'Transfer',
      originalPayee: 'Holiday',
      amount: -2000,
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: holiday.id,
    });

    const pending = {
      ...move,
      id: 'tx_waiting',
      amount: 1500,
      settled: '',
      ...pot('pot_mock_holiday'),
    };
    const updatedSendResult = await send({ type: 'transaction.created', data: pending });
    expect(await updatedSendResult.json()).toEqual({ imported: 0 });
    const laterAccountsResult = await accounts();
    expect(laterAccountsResult.find((account) => account.id === holiday.id)?.balance).toBe(
      holiday.balance + 2000,
    );

    const laterSendResult = await send({
      type: 'transaction.created',
      data: { ...move, id: 'tx_new', ...pot('pot_new') },
    });
    expect(await laterSendResult.json()).toEqual({
      ignored: true,
    });
    expect(seeded.logs).toContainEqual(
      expect.stringMatching(
        /^\[webhook\] Ignored: money moved to or from a pot the app doesn’t have yet/,
      ),
    );
  });
});
