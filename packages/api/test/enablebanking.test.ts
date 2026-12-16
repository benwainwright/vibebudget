import { createPublicKey, createVerify } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { EnableBankingClient, EnableBankingError, createJwt } from '../src/enablebanking/client.ts';
import { accountName, isBooked, mapTransaction, pickBalance } from '../src/enablebanking/mapping.ts';
import { createEnableBankingMock } from '../src/enablebanking/mock-bank.ts';
import { TEST_PRIVATE_KEY } from './helpers.ts';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString());

describe('createJwt', () => {
  it('signs an RS256 token for the application that the public key verifies', () => {
    const token = createJwt('app-id', TEST_PRIVATE_KEY, 1_000);
    const [header, payload, signature] = token.split('.') as [string, string, string];
    expect(decode(header)).toEqual({ typ: 'JWT', alg: 'RS256', kid: 'app-id' });
    expect(decode(payload)).toEqual({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: 1_000, exp: 4_600 });
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${header}.${payload}`);
    expect(verifier.verify(createPublicKey(TEST_PRIVATE_KEY), Buffer.from(signature, 'base64url'))).toBe(true);
  });
});

describe('EnableBankingClient', () => {
  it('reuses its token for 50 minutes', async () => {
    let now = 0;
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => json({ aspsps: [] }));
    const client = new EnableBankingClient({
      applicationId: 'app',
      privateKey: TEST_PRIVATE_KEY,
      fetch: fetch as unknown as typeof globalThis.fetch,
      now: () => now,
    });
    const token = () => (fetch.mock.calls.at(-1)?.[1]?.headers as Record<string, string>).authorization;
    await client.listAspsps('GB');
    const first = token();
    now = 49 * 60 * 1000;
    await client.listAspsps('GB');
    expect(token()).toBe(first);
    now = 51 * 60 * 1000;
    await client.listAspsps('GB');
    expect(token()).not.toBe(first);
    expect(fetch.mock.calls[0]?.[0]).toBe('https://api.enablebanking.com/aspsps?country=GB&psu_type=personal');
  });

  it('follows continuation keys to fetch every page of transactions', async () => {
    const pages: Record<string, unknown> = {
      'http://x.test/accounts/a/transactions?date_from=2026-12-01': { transactions: [{ id: 1 }], continuation_key: 'k1' },
      'http://x.test/accounts/a/transactions?date_from=2026-12-01&continuation_key=k1': { transactions: [{ id: 2 }] },
      'http://x.test/accounts/a/transactions': { transactions: [{ id: 3 }], continuation_key: null },
    };
    const fetch = vi.fn(async (url: string) => json(pages[url]));
    const client = new EnableBankingClient({
      applicationId: 'app',
      privateKey: TEST_PRIVATE_KEY,
      baseUrl: 'http://x.test/',
      fetch: fetch as unknown as typeof globalThis.fetch,
    });
    expect(await client.getTransactions('a', '2026-12-01')).toEqual([{ id: 1 }, { id: 2 }]);
    expect(await client.getTransactions('a')).toEqual([{ id: 3 }]);
  });

  it('uses the global fetch by default and explains failures', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('nope', { status: 401 }));
    const client = new EnableBankingClient({ applicationId: 'app', privateKey: TEST_PRIVATE_KEY });
    await expect(client.getBalances('a')).rejects.toThrow(/status 401: nope/);
    spy.mockResolvedValue(new Response('slow down', { status: 429 }));
    const error = await client.createSession('c').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(EnableBankingError);
    expect((error as Error).message).toMatch(/rate limit/);
    spy.mockRestore();
  });
});

describe('mapTransaction', () => {
  const amount = (value: string) => ({ currency: 'GBP', amount: value });

  it('signs amounts using the credit/debit indicator', () => {
    expect(
      mapTransaction({
        entry_reference: 'e1',
        status: 'BOOK',
        booking_date: '2026-12-01',
        transaction_amount: amount('10.50'),
        credit_debit_indicator: 'DBIT',
        creditor: { name: ' Shop ' },
        debtor: { name: 'Me' },
        remittance_information: ['CARD', 'PAYMENT'],
      }),
    ).toEqual({ importId: 'e1', date: '2026-12-01', amount: -1050, payee: 'Shop', memo: 'CARD PAYMENT' });
    expect(
      mapTransaction({
        transaction_id: 't1',
        status: 'BOOK',
        value_date: '2026-12-02',
        transaction_amount: amount('-5'),
        credit_debit_indicator: 'CRDT',
        debtor: { name: 'Friend' },
      }),
    ).toMatchObject({ importId: 't1', amount: 500, payee: 'Friend', memo: '' });
  });

  it('falls back to the description, and derives a stable id when the bank gives none', () => {
    const transaction = {
      status: 'BOOK',
      transaction_date: '2026-12-03T10:00:00',
      transaction_amount: amount('1.00'),
      credit_debit_indicator: 'DBIT' as const,
      note: 'COFFEE',
      creditor: null,
    };
    const mapped = mapTransaction(transaction);
    expect(mapped).toMatchObject({ date: '2026-12-03', payee: 'COFFEE', memo: '' });
    expect(mapped.importId).toMatch(/^hash:[0-9a-f]{32}$/);
    expect(mapTransaction(transaction).importId).toBe(mapped.importId);
    expect(
      mapTransaction({ status: 'BOOK', booking_date: '2026-12-03', transaction_amount: amount('1'), credit_debit_indicator: 'CRDT' }).payee,
    ).toBe('Unknown');
  });

  it('rejects transactions without a date', () => {
    expect(() => mapTransaction({ status: 'BOOK', transaction_amount: amount('1'), credit_debit_indicator: 'CRDT' })).toThrow(/no date/);
  });

  it('only treats booked transactions as booked', () => {
    const base = { transaction_amount: amount('1'), credit_debit_indicator: 'CRDT' as const };
    expect(isBooked({ ...base, status: 'BOOK' })).toBe(true);
    expect(isBooked({ ...base, status: 'PDNG' })).toBe(false);
  });
});

describe('pickBalance and accountName', () => {
  const balance = (balance_type: string, value: string) => ({
    name: balance_type,
    balance_type,
    balance_amount: { currency: 'GBP', amount: value },
  });

  it('prefers booked balances', () => {
    expect(pickBalance({ balances: [balance('ITAV', '1'), balance('CLBD', '2')] })).toBe(200);
    expect(pickBalance({ balances: [balance('OTHR', '3'), balance('INFO', '4')] })).toBe(300);
    expect(pickBalance({ balances: [] })).toBeNull();
  });

  it('builds a readable account name', () => {
    expect(accountName('Bank', { uid: 'u', currency: 'GBP', name: 'Joint', account_id: { iban: 'GB1234' } })).toBe('Bank Joint ••1234');
    expect(
      accountName('Bank', { uid: 'u', currency: 'GBP', product: 'Saver', account_id: { other: { identification: '99887766' } } }),
    ).toBe('Bank Saver ••7766');
    expect(accountName('Bank', { uid: 'u', currency: 'GBP', details: 'Card', account_id: null })).toBe('Bank Card');
    expect(accountName('Bank', { uid: 'u', currency: 'GBP' })).toBe('Bank Account');
  });
});

describe('Enable Banking mock', () => {
  const bank = createEnableBankingMock({ publicUrl: 'http://eb.test' });
  const jwt = { authorization: `Bearer ${createJwt('app', TEST_PRIVATE_KEY, Math.floor(Date.now() / 1000))}` };

  it('requires a signed JWT', async () => {
    expect((await bank.request('/aspsps?country=GB')).status).toBe(401);
    expect((await bank.request('/aspsps?country=GB', { headers: { authorization: 'Bearer x.y.z' } })).status).toBe(401);
    const unsigned = `${Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url')}.e30.`;
    expect((await bank.request('/aspsps?country=GB', { headers: { authorization: `Bearer ${unsigned}` } })).status).toBe(401);
  });

  it('lists banks by country and rejects unknown banks', async () => {
    expect(await (await bank.request('/aspsps?country=FI', { headers: jwt })).json()).toEqual({ aspsps: [] });
    const auth = await bank.request('/auth', {
      method: 'POST',
      headers: { ...jwt, 'content-type': 'application/json' },
      body: JSON.stringify({ aspsp: { name: 'Mock Bank', country: 'FI' }, state: 's', redirect_url: 'http://x.test' }),
    });
    expect(auth.status).toBe(422);
    expect((await bank.request('/mock/authorise/nope')).status).toBe(404);
  });

  it('filters transactions by date', async () => {
    await bank.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '7.00', name: 'Refund', date: '2099-01-01' }),
    });
    await bank.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '-1.00', name: 'Cafe' }),
    });
    const response = await bank.request('/accounts/a/transactions?date_from=2099-01-01', { headers: jwt });
    expect(await response.json()).toEqual({
      transactions: [expect.objectContaining({ debtor: { name: 'Refund' }, credit_debit_indicator: 'CRDT' })],
      continuation_key: null,
    });
  });
});
