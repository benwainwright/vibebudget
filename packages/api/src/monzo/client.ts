import { MS_PER_DAY } from '@budget/core';
import { HttpStatus } from '../http-status.ts';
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
  now?: () => number;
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
  /** How the money moved, e.g. uk_retail_pot for a move into or out of a pot, bacs for a direct debit. */
  scheme?: string;
  /** Only set on declined transactions. */
  decline_reason?: string | null;
  metadata?: Record<string, string> | null;
}

export interface MonzoBalance {
  /** Available balance in minor units, including pending card payments. */
  balance: number;
  /** The balance plus what's in the account's pots. */
  total_balance?: number;
  currency: string;
}

export interface MonzoPot {
  id: string;
  name: string;
  /** Minor units. */
  balance: number;
  currency: string;
  deleted: boolean;
}

export interface MonzoWebhook {
  id: string;
  account_id: string;
  url: string;
}

export class MonzoError extends Error {
  /** Monzo's error code, e.g. forbidden.insufficient_permissions. */
  readonly code: string | undefined;

  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(
      status === HttpStatus.TooManyRequests
        ? 'Monzo rate limit reached. Try again in a few minutes.'
        : `Monzo request failed with status ${String(status)}: ${body}`,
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
/** Monzo refuses requests spanning more than a year (8760 hours), so fetch history in shorter windows. */
const WINDOW_DAYS = 360;
const WINDOW_MS = WINDOW_DAYS * MS_PER_DAY;

export class MonzoClient {
  private readonly apiUrl: string;
  private readonly authUrl: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;

  constructor(private readonly config: MonzoConfig) {
    this.now = config.now ?? Date.now;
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
    return this.send(`${path}?${String(query)}`, {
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

  async pots(accessToken: string, accountId: string): Promise<MonzoPot[]> {
    return (await this.get<{ pots: MonzoPot[] }>(accessToken, '/pots', new URLSearchParams({ current_account_id: accountId }))).pots;
  }

  /**
   * Moves money between the account and a pot: a positive amount goes into the
   * pot, a negative one comes out. Monzo ignores a repeat with the same dedupe id.
   */
  async movePot(accessToken: string, input: { potId: string; accountId: string; amount: number; dedupeId: string }): Promise<MonzoPot> {
    const deposit = input.amount > 0;
    const form = new URLSearchParams({
      [deposit ? 'source_account_id' : 'destination_account_id']: input.accountId,
      amount: String(Math.abs(input.amount)),
      dedupe_id: input.dedupeId,
    });
    return this.send(`/pots/${encodeURIComponent(input.potId)}/${deposit ? 'deposit' : 'withdraw'}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body: form.toString(),
    });
  }

  async webhooks(accessToken: string, accountId: string): Promise<MonzoWebhook[]> {
    return (await this.get<{ webhooks: MonzoWebhook[] }>(accessToken, '/webhooks', new URLSearchParams({ account_id: accountId })))
      .webhooks;
  }

  /** Asks Monzo to POST each new transaction on the account to `url`. */
  async registerWebhook(accessToken: string, accountId: string, url: string): Promise<MonzoWebhook> {
    return (
      await this.send<{ webhook: MonzoWebhook }>('/webhooks', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
        },
        body: new URLSearchParams({ account_id: accountId, url }).toString(),
      })
    ).webhook;
  }

  async deleteWebhook(accessToken: string, webhookId: string): Promise<void> {
    await this.send(`/webhooks/${encodeURIComponent(webhookId)}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
    });
  }

  /**
   * Every transaction created after `since` (an RFC 3339 time), oldest first.
   * Walks forward in windows of under a year, following pages within each.
   */
  async transactions(accessToken: string, accountId: string, since: string): Promise<MonzoTransaction[]> {
    const transactions: MonzoTransaction[] = [];
    // A day of slack, so nothing is missed if clocks disagree.
    const end = this.now() + MS_PER_DAY;
    for (let start = Date.parse(since); start < end; start += WINDOW_MS) {
      const before = new Date(Math.min(start + WINDOW_MS, end)).toISOString();
      let cursor = new Date(start).toISOString();
      for (;;) {
        const query = new URLSearchParams({ account_id: accountId, since: cursor, before, limit: String(PAGE_SIZE) });
        query.append('expand[]', 'merchant');
        const page = (await this.get<{ transactions: MonzoTransaction[] }>(accessToken, '/transactions', query)).transactions;
        transactions.push(...page);
        const last = page.at(-1);
        if (page.length < PAGE_SIZE || !last) break;
        // Monzo accepts a transaction id as `since`, meaning "after this one".
        cursor = last.id;
      }
    }
    return transactions;
  }
}
