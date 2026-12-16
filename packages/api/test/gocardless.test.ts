import { describe, expect, it, vi } from 'vitest';
import { GoCardlessClient, GoCardlessError } from '../src/gocardless/client.ts';
import { accountName, mapTransaction, pickBalance } from '../src/gocardless/mapping.ts';
import { createMockBank } from '../src/gocardless/mock-bank.ts';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('GoCardlessClient', () => {
  it('gets an access token once and reuses it until it is about to expire', async () => {
    let now = 0;
    const fetch = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith('/token/new/') ? json({ access: `token-${now}`, access_expires: 120 }) : json([]),
    );
    const client = new GoCardlessClient({ secretId: 'a', secretKey: 'b', fetch: fetch as typeof globalThis.fetch, now: () => now });
    await client.listInstitutions('GB');
    await client.listInstitutions('GB');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[0]?.[0]).toBe('https://bankaccountdata.gocardless.com/api/v2/token/new/');
    now = 61_000;
    await client.listInstitutions('GB');
    expect(fetch).toHaveBeenCalledTimes(5);
    const lastInit = fetch.mock.calls[4] as unknown as [string, RequestInit];
    expect((lastInit[1].headers as Record<string, string>).authorization).toBe('Bearer token-61000');
  });

  it('passes date_from when fetching transactions', async () => {
    const fetch = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith('/token/new/') ? json({ access: 't', access_expires: 1000 }) : json({ transactions: { booked: [] } }),
    );
    const client = new GoCardlessClient({
      secretId: 'a',
      secretKey: 'b',
      baseUrl: 'http://x.test',
      fetch: fetch as typeof globalThis.fetch,
    });
    await client.getTransactions('acc', '2026-12-01');
    await client.getTransactions('acc');
    expect(fetch.mock.calls[1]?.[0]).toBe('http://x.test/api/v2/accounts/acc/transactions/?date_from=2026-12-01');
    expect(fetch.mock.calls[2]?.[0]).toBe('http://x.test/api/v2/accounts/acc/transactions/');
  });

  it('uses the global fetch by default', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ detail: 'nope' }, 401));
    const client = new GoCardlessClient({ secretId: 'a', secretKey: 'b' });
    await expect(client.listInstitutions('GB')).rejects.toThrow(/status 401/);
    spy.mockRestore();
  });

  it('explains rate limiting', async () => {
    const fetch = vi.fn(async () => new Response('slow down', { status: 429 }));
    const client = new GoCardlessClient({ secretId: 'a', secretKey: 'b', fetch: fetch as typeof globalThis.fetch });
    const error = await client.getBalances('x').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GoCardlessError);
    expect((error as GoCardlessError).status).toBe(429);
    expect((error as Error).message).toMatch(/rate limit/);
  });
});

describe('mapTransaction', () => {
  it('uses the creditor for outflows and the debtor for inflows', () => {
    expect(
      mapTransaction({
        transactionId: 't1',
        bookingDate: '2026-12-01',
        transactionAmount: { amount: '-10.50', currency: 'GBP' },
        creditorName: ' Shop ',
        debtorName: 'Me',
        remittanceInformationUnstructured: 'CARD PAYMENT',
      }),
    ).toEqual({ importId: 't1', date: '2026-12-01', amount: -1050, payee: 'Shop', memo: 'CARD PAYMENT' });
    expect(
      mapTransaction({
        internalTransactionId: 'i1',
        valueDate: '2026-12-02',
        transactionAmount: { amount: '5', currency: 'GBP' },
        debtorName: 'Friend',
      }),
    ).toMatchObject({ importId: 'i1', date: '2026-12-02', payee: 'Friend', memo: '' });
  });

  it('falls back to the description, and derives a stable id when the bank gives none', () => {
    const transaction = {
      bookingDateTime: '2026-12-03T10:00:00Z',
      transactionAmount: { amount: '-1.00', currency: 'GBP' },
      remittanceInformationUnstructuredArray: ['COFFEE', 'SHOP'],
    };
    const mapped = mapTransaction(transaction);
    expect(mapped).toMatchObject({ date: '2026-12-03', payee: 'COFFEE SHOP', memo: '' });
    expect(mapped.importId).toMatch(/^hash:[0-9a-f]{32}$/);
    expect(mapTransaction(transaction).importId).toBe(mapped.importId);
    expect(
      mapTransaction({ bookingDate: '2026-12-03', transactionAmount: { amount: '1', currency: 'GBP' }, additionalInformation: 'INTEREST' })
        .payee,
    ).toBe('INTEREST');
    expect(mapTransaction({ bookingDate: '2026-12-03', transactionAmount: { amount: '1', currency: 'GBP' } }).payee).toBe('Unknown');
  });

  it('rejects transactions without a date', () => {
    expect(() => mapTransaction({ transactionAmount: { amount: '1', currency: 'GBP' } })).toThrow(/no date/);
  });
});

describe('pickBalance', () => {
  it('prefers booked balances', () => {
    const balance = (balanceType: string, amount: string) => ({ balanceType, balanceAmount: { amount, currency: 'GBP' } });
    expect(pickBalance({ balances: [balance('interimAvailable', '1'), balance('interimBooked', '2')] })).toBe(200);
    expect(pickBalance({ balances: [balance('somethingElse', '3'), balance('expected', '4')] })).toBe(400);
    expect(pickBalance({ balances: [balance('somethingElse', '3'), balance('other', '5')] })).toBe(300);
    expect(pickBalance({ balances: [] })).toBeNull();
  });
});

describe('accountName', () => {
  it('builds a readable name', () => {
    expect(accountName('Bank', { account: { displayName: 'Joint', iban: 'GB1234' } })).toBe('Bank Joint ••1234');
    expect(accountName('Bank', { account: { product: 'Saver', bban: '99887766' } })).toBe('Bank Saver ••7766');
    expect(accountName('Bank', { account: { ownerName: 'Ben' } })).toBe('Bank Ben');
    expect(accountName('Bank', { account: {} })).toBe('Bank Account');
  });
});

describe('mock bank', () => {
  const bank = createMockBank({ publicUrl: 'http://mock.test' });
  const auth = { authorization: 'Bearer mock-access' };

  it('requires the mock token', async () => {
    expect((await bank.request('/api/v2/institutions/?country=GB')).status).toBe(401);
  });

  it('lists institutions by country', async () => {
    expect(await (await bank.request('/api/v2/institutions/?country=fr', { headers: auth })).json()).toEqual([]);
    expect(await (await bank.request('/api/v2/institutions/', { headers: auth })).json()).toEqual([]);
    expect((await bank.request('/api/v2/institutions/NOPE/', { headers: auth })).status).toBe(404);
  });

  it('returns 404 for unknown requisitions', async () => {
    expect((await bank.request('/api/v2/requisitions/nope/', { headers: auth })).status).toBe(404);
    expect((await bank.request('/mock/authorise/nope')).status).toBe(404);
  });

  it('filters transactions by date and records added outflows', async () => {
    await bank.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '-3.00', name: 'Cafe', date: '2099-01-01' }),
    });
    await bank.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '1.00', name: 'Refund' }),
    });
    const response = await bank.request('/api/v2/accounts/x/transactions/?date_from=2099-01-01', { headers: auth });
    const body = (await response.json()) as { transactions: { booked: { creditorName: string }[] } };
    expect(body.transactions.booked).toEqual([expect.objectContaining({ creditorName: 'Cafe' })]);
  });

  it('uses the real clock by default', async () => {
    const response = await bank.request('/api/v2/accounts/x/transactions/', { headers: auth });
    const body = (await response.json()) as { transactions: { booked: unknown[] } };
    expect(body.transactions.booked.length).toBeGreaterThanOrEqual(4);
  });
});
