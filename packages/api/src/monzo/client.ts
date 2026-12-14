/**
 * A small client for the Monzo Developer API, which gives free access to your
 * own Monzo accounts. https://docs.monzo.com
 */

export const MONZO_API_URL = 'https://api.monzo.com';
export const MONZO_AUTH_URL = 'https://auth.monzo.com';

export interface MonzoConfig {
  clientId: string;
  clientSecret: string;
  apiUrl?: string;
  authUrl?: string;
  fetch?: typeof fetch;
}

export interface MonzoTokenResponse {
  access_token: string;
  refresh_token: string;
  /** Seconds until the access token expires. */
  expires_in: number;
  user_id: string;
}

export interface MonzoAccount {
  id: string;
  description: string;
  created: string;
  closed?: boolean;
  /** uk_retail or uk_retail_joint. */
  type?: string;
  currency?: string;
  account_number?: string;
}

export interface MonzoTransaction {
  id: string;
  /** RFC 3339 timestamp. */
  created: string;
  /** Minor units (pence); negative for money going out. */
  amount: number;
  currency: string;
  description: string;
  /** An object when expanded with expand[]=merchant. */
  merchant?: { name?: string | null } | string | null;
  counterparty?: { name?: string | null } | null;
  notes?: string | null;
  /** When the transaction settled; empty while it's still pending. */
  settled?: string | null;
  /** Only set on declined transactions. */
  decline_reason?: string | null;
  metadata?: Record<string, string> | null;
}

export interface MonzoBalance {
  /** Available balance in minor units, including pending card payments. */
  balance: number;
  currency: string;
}

export class MonzoError extends Error {
  /** Monzo's error code, e.g. forbidden.insufficient_permissions. */
  readonly code: string | undefined;

  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(
      status === 429
        ? 'Monzo rate limit reached. Try again in a few minutes.'
        : `Monzo request failed with status ${status}: ${body}`,
    );
    this.name = 'MonzoError';
    try {
      this.code = (JSON.parse(body) as { code?: string }).code;
    } catch {
      this.code = undefined;
    }
  }
}

/** Monzo returns at most 100 transactions per request. */
const PAGE_SIZE = 100;

export class MonzoClient {
  private readonly apiUrl: string;
  private readonly authUrl: string;
  private readonly fetch: typeof fetch;

  constructor(private readonly config: MonzoConfig) {
    this.apiUrl = (config.apiUrl ?? MONZO_API_URL).replace(/\/$/, '');
    this.authUrl = config.authUrl ?? MONZO_AUTH_URL;
    this.fetch = config.fetch ?? globalThis.fetch.bind(globalThis);
  }

  /** The Monzo sign-in page that sends the user back to redirectUri with ?code=&state=. */
  authorizeUrl(input: { redirectUri: string; state: string }): string {
    const url = new URL(this.authUrl);
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('redirect_uri', input.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', input.state);
    return url.toString();
  }

  private async send<T>(path: string, init: RequestInit): Promise<T> {
    const response = await this.fetch(`${this.apiUrl}${path}`, init);
    if (!response.ok) throw new MonzoError(response.status, await response.text());
    return (await response.json()) as T;
  }

  private token(form: Record<string, string>): Promise<MonzoTokenResponse> {
    return this.send('/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({ client_id: this.config.clientId, client_secret: this.config.clientSecret, ...form }).toString(),
    });
  }

  exchangeCode(input: { code: string; redirectUri: string }): Promise<MonzoTokenResponse> {
    return this.token({ grant_type: 'authorization_code', code: input.code, redirect_uri: input.redirectUri });
  }

  refresh(refreshToken: string): Promise<MonzoTokenResponse> {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  private get<T>(accessToken: string, path: string, query: URLSearchParams): Promise<T> {
    return this.send(`${path}?${query}`, {
      method: 'GET',
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
    });
  }

  async accounts(accessToken: string): Promise<MonzoAccount[]> {
    return (await this.get<{ accounts: MonzoAccount[] }>(accessToken, '/accounts', new URLSearchParams())).accounts;
  }

  balance(accessToken: string, accountId: string): Promise<MonzoBalance> {
    return this.get(accessToken, '/balance', new URLSearchParams({ account_id: accountId }));
  }

  /** Every transaction created after `since` (an RFC 3339 time), oldest first, following pages. */
  async transactions(accessToken: string, accountId: string, since: string): Promise<MonzoTransaction[]> {
    const transactions: MonzoTransaction[] = [];
    let cursor = since;
    for (;;) {
      const query = new URLSearchParams({ account_id: accountId, since: cursor, limit: String(PAGE_SIZE) });
      query.append('expand[]', 'merchant');
      const page = (await this.get<{ transactions: MonzoTransaction[] }>(accessToken, '/transactions', query)).transactions;
      transactions.push(...page);
      const last = page.at(-1);
      if (page.length < PAGE_SIZE || !last) return transactions;
      // Monzo accepts a transaction id as `since`, meaning "after this one".
      cursor = last.id;
    }
  }
}
