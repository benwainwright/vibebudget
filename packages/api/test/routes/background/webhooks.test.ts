import { afterEach, describe, expect, it, vi } from 'vitest';
import { anyText, textMatching } from '#test/support/matchers.ts';
import { NOW } from '#test/support/now.ts';
import { ownersReport } from '#test/support/owners-report.ts';
import { cron, hookPath, link, monzoApp, seeded, send, SITE } from '#test/support/webhooks-fixtures.ts';

describe('Monzo webhooks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
      const sendResult = await send({ type: 'transaction.created', data: { ...base, ...data } });
      expect(await sendResult.json()).toEqual({ ignored: true });
    }
    expect(seeded.logs.filter((line) => line.startsWith('[webhook] Ignored: a transaction the app leaves out'))).toHaveLength(3);
    for (const missing of ['id', 'created', 'description', 'amount']) {
      const data = Object.fromEntries(Object.entries(base).filter(([name]) => name !== missing));
      const updatedSendResult = await send({ type: 'transaction.created', data });
      expect(await updatedSendResult.json()).toEqual({ ignored: true });
    }
    expect(seeded.logs.filter((line) => line.startsWith('[webhook] Ignored: the transaction’s details are missing'))).toHaveLength(4);
  });

  it('logs a message it can’t read', async () => {
    const response = await monzoApp.app.request(`${SITE}${hookPath}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nope":1}',
    });
    expect(response.status).toBe(400);
    await monzoApp.app.request(`${SITE}${hookPath}`, { method: 'POST', body: new TextEncoder().encode('plain') });
    expect(seeded.logs).toContain('[webhook] Monzo called the webhook {"contentType":null}');
    expect(seeded.logs).toContain('[webhook] Monzo’s message wasn’t in the shape expected {"body":"{\\"nope\\":1}"}');
  });

  it('ignores other events and unknown accounts, and has Monzo try again when recording fails', async () => {
    await link();
    const sendResult = await send({ type: 'balance.updated' });
    expect(await sendResult.json()).toEqual({ ignored: true });
    const updatedSendResult = await send({ type: 'transaction.created', data: {} });
    expect(await updatedSendResult.json()).toEqual({ ignored: true });

    const transaction = { account_id: 'acc_other', id: 'tx_1', amount: -100, created: '2026-12-14T09:00:00Z', description: 'X' };
    const laterSendResult = await send({ type: 'transaction.created', data: transaction });
    expect(await laterSendResult.json()).toEqual({ ignored: true });

    vi.spyOn(monzoApp.repository.pending, 'savePending').mockRejectedValueOnce(new Error('Database asleep'));
    const failed = await send({ type: 'transaction.created', data: { ...transaction, account_id: 'acc_mock_monzo' } });
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: 'Database asleep' });

    await monzoApp.monzoMock.request('/mock/expire', { method: 'POST' });
    expect(seeded.logs).toEqual(
      expect.arrayContaining([
        '[webhook] Ignored: not about a transaction {"type":"balance.updated","account":null}',
        '[webhook] Ignored: no linked account has that Monzo id {"monzoAccount":"acc_other"}',
        '[webhook] Recording failed, so Monzo will try again {"monzoAccount":"acc_mock_monzo","transaction":"tx_1","amount":-100,"settled":false,"error":"Database asleep"}',
      ]),
    );
    const daily = await ownersReport<{ webhooks: { error?: string }[] }>(await cron(SITE));
    expect(daily.webhooks[0]?.error).toMatch(/re-approve access every 90 days/);
    expect(seeded.logs).toContainEqual(
      expect.stringMatching(/^\[webhook\] Couldn’t register the webhook \(daily sync\) .*re-approve access/),
    );

    const [status] = await monzoApp.call.body('GET', '/bank/webhooks');
    expect(status).toEqual({
      accountId: anyText,
      checkedAt: NOW.toISOString(),
      address: null,
      error: textMatching(/re-approve access/),
      lastMessage: { at: NOW.toISOString(), outcome: 'Recording failed, so Monzo will send it again', amount: -100 },
    });
  });
});
