import { describe, expect, it, vi } from 'bun:test';
import { createMonzoMock } from '#src/monzo/mock-bank/create-monzo-mock.ts';
import { ACCOUNT_ID, MockMonzo } from '#src/monzo/mock-bank/mock-monzo.ts';
import { MonzoProvider } from '#src/monzo/provider.ts';
import type { MonzoTransaction } from '#src/monzo/types.ts';
import { mockMonzo } from '#test/support/mock-monzo.ts';
import { memoryStore, tokens } from '#test/support/monzo-fixtures.ts';
import { NOW } from '#test/support/now.ts';

describe('Monzo mock', () => {
  it('dates its transactions from today by default', async () => {
    expect(await createMonzoMock().request('/accounts')).toHaveProperty('status', 401);
  });

  it.each([
    ['2027-01-01T12:00:00Z', ['2027-01-01']],
    ['2027-01-03T12:00:00Z', ['2027-01-01', '2027-01-02', '2027-01-03']],
    ['2027-01-20T12:00:00Z', ['2027-01-16', '2027-01-17', '2027-01-18', '2027-01-19', '2027-01-20']],
  ])('starts with payments from this month and none to come, on %s', (today, dates) => {
    const listed = new MockMonzo(() => new Date(today)).listTransactionsOf(ACCOUNT_ID);
    expect([...new Set(listed.map(({ created }) => created.slice(0, 10)))]).toEqual(dates);
  });

  it('refuses bad tokens and grants, and pages transactions', async () => {
    const { bank } = mockMonzo();
    const form = (body: Record<string, string>) =>
      bank.request('/oauth2/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(body).toString(),
      });
    expect(await form({ grant_type: 'authorization_code', code: 'nope' })).toHaveProperty('status', 400);
    expect(await form({ grant_type: 'refresh_token', refresh_token: 'nope' })).toHaveProperty('status', 400);
    expect(await form({ grant_type: 'refresh_token' })).toHaveProperty('status', 400);
    expect(await bank.request('/accounts')).toHaveProperty('status', 401);

    const signIn = await bank.request('/auth?redirect_uri=http://app.test/cb&state=s');
    const code = new URL(signIn.headers.get('location') as string).searchParams.get('code') as string;
    const formResult = await form({ grant_type: 'authorization_code', code });
    const { access_token } = (await formResult.json()) as { access_token: string };
    const headers = { authorization: `Bearer ${access_token}` };
    expect(await bank.request('/balance', { headers })).toHaveProperty('status', 403);
    await bank.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '12.00', name: 'Refund' }),
    });
    const requestResult = await bank.request('/transactions?account_id=acc', { headers });
    const all = (await requestResult.json()) as {
      transactions: MonzoTransaction[];
    };
    expect(all.transactions).toHaveLength(7);
    const updatedRequestResult = await bank.request(`/transactions?account_id=acc&since=${String(all.transactions[4]?.id)}&limit=1`, {
      headers,
    });
    const after = (await updatedRequestResult.json()) as { transactions: MonzoTransaction[] };
    expect(after.transactions.map((transaction) => transaction.id)).toEqual<unknown>([all.transactions[5]?.id]);
  });

  it('keeps one webhook at the address given, leaving webhooks it didn’t make alone', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now: () => NOW.getTime() });
    const listed = vi.spyOn(client, 'listWebhooks').mockResolvedValueOnce([
      { id: 'old', account_id: 'acc', url: 'https://old.test/api/webhooks/monzo/abc' },
      { id: 'theirs', account_id: 'acc', url: 'https://ifttt.test/hook' },
      { id: 'current', account_id: 'acc', url: 'https://new.test/api/webhooks/monzo/abc' },
    ]);
    const removed = vi.spyOn(client, 'deleteWebhook').mockResolvedValue();
    const added = vi.spyOn(client, 'registerWebhook');
    await provider.ensureWebhook({ accountId: 'acc', linkId: 'link', url: 'https://new.test/api/webhooks/monzo/abc' });
    expect(listed).toHaveBeenCalledWith('access', 'acc');
    expect(removed.mock.calls).toEqual([['access', 'old']]);
    expect(added).not.toHaveBeenCalled();
  });
});
