import { createSign } from 'node:crypto';

/**
 * A small client for the Enable Banking API.
 * https://enablebanking.com/docs/api/reference
 *
 * Every request carries a short-lived JWT signed with your application's
 * private key (RS256), with the application id as the key id.
 */

export const ENABLE_BANKING_BASE_URL = 'https://api.enablebanking.com';

export interface EnableBankingConfig {
  applicationId: string;
  /** The application's private key, in PEM format. */
  privateKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export interface EbAmount {
  currency: string;
  amount: string;
}

export interface EbAspsp {
  name: string;
  country: string;
  logo: string;
  /** Longest consent the bank allows, in seconds. */
  maximum_consent_validity: number;
  psu_types: string[];
  beta: boolean;
}

export interface EbAccount {
  uid: string;
  account_id?: { iban?: string; other?: { identification?: string } } | null;
  name?: string | null;
  details?: string | null;
  product?: string | null;
  currency: string;
}

export interface EbSession {
  session_id: string;
  accounts: EbAccount[];
}

export interface EbTransaction {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: EbAmount;
  credit_debit_indicator: 'CRDT' | 'DBIT';
  status: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
  remittance_information?: string[] | null;
  note?: string | null;
}

export interface EbBalances {
  balances: { name: string; balance_amount: EbAmount; balance_type: string }[];
}

export class EnableBankingError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(
      status === 429
        ? 'Enable Banking rate limit reached for this account. Banks allow only a few syncs per day; try again later.'
        : `Enable Banking request failed with status ${status}: ${body}`,
    );
    this.name = 'EnableBankingError';
  }
}

const base64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

/** Builds the RS256 JWT that authenticates every request. */
export function createJwt(applicationId: string, privateKey: string, nowSeconds: number): string {
  const header = base64url(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: applicationId }));
  const payload = base64url(
    JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: nowSeconds, exp: nowSeconds + 3600 }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${base64url(signer.sign(privateKey))}`;
}

export class EnableBankingClient {
  private readonly baseUrl: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private token: { jwt: string; expiresAt: number } | null = null;

  constructor(private readonly config: EnableBankingConfig) {
    this.baseUrl = (config.baseUrl ?? ENABLE_BANKING_BASE_URL).replace(/\/$/, '');
    this.fetch = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.now = config.now ?? Date.now;
  }

  private jwt(): string {
    const now = this.now();
    if (!this.token || this.token.expiresAt <= now) {
      const seconds = Math.floor(now / 1000);
      // Reuse the token for 50 of its 60 minutes.
      this.token = { jwt: createJwt(this.config.applicationId, this.config.privateKey, seconds), expiresAt: now + 50 * 60 * 1000 };
    }
    return this.token.jwt;
  }

  private async send<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json', authorization: `Bearer ${this.jwt()}` };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await this.fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      throw new EnableBankingError(response.status, await response.text());
    }
    return (await response.json()) as T;
  }

  async listAspsps(country: string): Promise<EbAspsp[]> {
    const result = await this.send<{ aspsps: EbAspsp[] }>('GET', `/aspsps?country=${encodeURIComponent(country)}&psu_type=personal`);
    return result.aspsps;
  }

  startAuthorization(input: {
    aspsp: { name: string; country: string };
    validUntil: string;
    redirectUrl: string;
    state: string;
  }): Promise<{ url: string; authorization_id: string }> {
    return this.send('POST', '/auth', {
      access: { valid_until: input.validUntil },
      aspsp: input.aspsp,
      state: input.state,
      redirect_url: input.redirectUrl,
      psu_type: 'personal',
    });
  }

  createSession(code: string): Promise<EbSession> {
    return this.send('POST', '/sessions', { code });
  }

  getBalances(accountId: string): Promise<EbBalances> {
    return this.send('GET', `/accounts/${encodeURIComponent(accountId)}/balances`);
  }

  /** Fetches every page of transactions. */
  async getTransactions(accountId: string, dateFrom?: string): Promise<EbTransaction[]> {
    const transactions: EbTransaction[] = [];
    let continuationKey: string | null | undefined;
    do {
      const query = new URLSearchParams();
      if (dateFrom) query.set('date_from', dateFrom);
      if (continuationKey) query.set('continuation_key', continuationKey);
      const suffix = query.size > 0 ? `?${query}` : '';
      const page = await this.send<{ transactions: EbTransaction[]; continuation_key?: string | null }>(
        'GET',
        `/accounts/${encodeURIComponent(accountId)}/transactions${suffix}`,
      );
      transactions.push(...page.transactions);
      continuationKey = page.continuation_key;
    } while (continuationKey);
    return transactions;
  }
}
