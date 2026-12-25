import { MS_PER_DAY } from '@budget/core';
import { HttpStatus } from '../http-status.ts';

export const MONZO_API_URL = 'https://api.monzo.com';
export const MONZO_AUTH_URL = 'https://auth.monzo.com';

export interface MonzoConfig {
  clientId: string;
  clientSecret: string;
  apiUrl?: string | undefined;
  authUrl?: string | undefined;
  fetch?: typeof fetch;
  now?: () => number;
}

export interface MonzoTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user_id: string;
}

export interface MonzoAccount {
  id: string;
  description: string;
  created: string;
  closed?: boolean;
  type?: string;
  currency?: string;
  account_number?: string;
}

export interface MonzoTransaction {
  id: string;
  created: string;
  amount: number;
  currency: string;
  description: string;
  merchant?: string | { name?: string | null } | null;
  counterparty?: { name?: string | null } | null;
  notes?: string | null;
  settled?: string | null | undefined;
  scheme?: string | undefined;
  decline_reason?: string | null;
  metadata?: Record<string, string> | null;
}

export interface MonzoBalance {
  balance: number;
  total_balance?: number;
  currency: string;
}

export interface MonzoPot {
  id: string;
  name: string;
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

const PAGE_SIZE = 100;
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
    this.fetch = config.fetch ?? fetch.bind(globalThis);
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

  private get<T>({ accessToken, path, query }: { accessToken: string; path: string; query: URLSearchParams }): Promise<T> {
    return this.send(`${path}?${String(query)}`, {
      method: 'GET',
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
    });
  }

  authorizeUrl(input: { redirectUri: string; state: string }): string {
    const url = new URL(this.authUrl);
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('redirect_uri', input.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', input.state);
    return url.toString();
  }

  exchangeCode(input: { code: string; redirectUri: string }): Promise<MonzoTokenResponse> {
    return this.token({ grant_type: 'authorization_code', code: input.code, redirect_uri: input.redirectUri });
  }

  refresh(refreshToken: string): Promise<MonzoTokenResponse> {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  async accounts(accessToken: string): Promise<MonzoAccount[]> {
    return (await this.get<{ accounts: MonzoAccount[] }>({ accessToken, path: '/accounts', query: new URLSearchParams() })).accounts;
  }

  balance(accessToken: string, accountId: string): Promise<MonzoBalance> {
    return this.get({ accessToken, path: '/balance', query: new URLSearchParams({ account_id: accountId }) });
  }

  async pots(accessToken: string, accountId: string): Promise<MonzoPot[]> {
    return (
      await this.get<{ pots: MonzoPot[] }>({ accessToken, path: '/pots', query: new URLSearchParams({ current_account_id: accountId }) })
    ).pots;
  }

  async movePot(accessToken: string, input: { potId: string; accountId: string; amount: number; dedupeId: string }): Promise<MonzoPot> {
    const isDeposit = input.amount > 0;
    const form = new URLSearchParams({
      [isDeposit ? 'source_account_id' : 'destination_account_id']: input.accountId,
      amount: String(Math.abs(input.amount)),
      dedupe_id: input.dedupeId,
    });
    return this.send(`/pots/${encodeURIComponent(input.potId)}/${isDeposit ? 'deposit' : 'withdraw'}`, {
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
    return (
      await this.get<{ webhooks: MonzoWebhook[] }>({
        accessToken,
        path: '/webhooks',
        query: new URLSearchParams({ account_id: accountId }),
      })
    ).webhooks;
  }

  async registerWebhook({ accessToken, accountId, url }: { accessToken: string; accountId: string; url: string }): Promise<MonzoWebhook> {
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

  async transactions(accessToken: string, accountId: string, since: string): Promise<MonzoTransaction[]> {
    const transactions: MonzoTransaction[] = [];
    const end = this.now() + MS_PER_DAY;
    for (let start = Date.parse(since); start < end; start += WINDOW_MS) {
      const before = new Date(Math.min(start + WINDOW_MS, end)).toISOString();
      let cursor = new Date(start).toISOString();
      for (;;) {
        const query = new URLSearchParams({ account_id: accountId, since: cursor, before, limit: String(PAGE_SIZE) });
        query.append('expand[]', 'merchant');
        const page = (await this.get<{ transactions: MonzoTransaction[] }>({ accessToken, path: '/transactions', query })).transactions;
        transactions.push(...page);
        const last = page.at(-1);
        if (page.length < PAGE_SIZE || !last) break;
        cursor = last.id;
      }
    }
    return transactions;
  }
}
