import {
  accountsSchema,
  balanceSchema,
  potsSchema,
  tokenSchema,
  transactionsSchema,
  webhooksSchema,
} from './schemas.ts';
import { MS_PER_DAY } from '@budget/core';
import type {
  MonzoConfig,
  MonzoTokenResponse,
  MonzoAccount,
  MonzoBalance,
  MonzoPot,
  MonzoWebhook,
  MonzoTransaction,
} from './types.ts';
import { MonzoError } from './monzo-error.ts';

export const MONZO_API_URL = 'https://api.monzo.com';

export const MONZO_AUTH_URL = 'https://auth.monzo.com';

const PAGE_SIZE = 100;

const WINDOW_DAYS = 360;

const WINDOW_MS = WINDOW_DAYS * MS_PER_DAY;

interface TransactionsInput {
  accessToken: string;
  accountId: string;
  since: string;
}

export class MonzoClient {
  private readonly apiUrl: string;
  private readonly authUrl: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;

  public constructor(private readonly config: MonzoConfig) {
    this.now = config.now ?? Date.now;
    this.apiUrl = (config.apiUrl ?? MONZO_API_URL).replace(/\/$/, '');
    this.authUrl = config.authUrl ?? MONZO_AUTH_URL;
    this.fetch = config.fetch ?? fetch.bind(globalThis);
  }

  public authorizeUrl(input: { redirectUri: string; state: string }): string {
    const url = new URL(this.authUrl);
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('redirect_uri', input.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', input.state);
    return url.href;
  }

  public exchangeCode(input: { code: string; redirectUri: string }): Promise<MonzoTokenResponse> {
    return this.token({
      grant_type: 'authorization_code',
      code: input.code,
      redirect_uri: input.redirectUri,
    });
  }

  public refresh(refreshToken: string): Promise<MonzoTokenResponse> {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  public async accounts(accessToken: string): Promise<MonzoAccount[]> {
    const answer = await this.get({ accessToken, path: '/accounts', query: new URLSearchParams() });
    return accountsSchema.parse(answer).accounts;
  }

  public async balance(accessToken: string, accountId: string): Promise<MonzoBalance> {
    const query = new URLSearchParams({ account_id: accountId });
    return balanceSchema.parse(await this.get({ accessToken, path: '/balance', query }));
  }

  public async pots(accessToken: string, accountId: string): Promise<MonzoPot[]> {
    const query = new URLSearchParams({ current_account_id: accountId });
    return potsSchema.parse(await this.get({ accessToken, path: '/pots', query })).pots;
  }

  public async movePot(
    accessToken: string,
    input: { potId: string; accountId: string; amount: number; dedupeId: string },
  ): Promise<void> {
    const isDeposit = input.amount > 0;
    const form = new URLSearchParams({
      [isDeposit ? 'source_account_id' : 'destination_account_id']: input.accountId,
      amount: String(Math.abs(input.amount)),
      dedupe_id: input.dedupeId,
    });
    await this.send(
      `/pots/${encodeURIComponent(input.potId)}/${isDeposit ? 'deposit' : 'withdraw'}`,
      {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
        },
        body: form.toString(),
      },
    );
  }

  public async webhooks(accessToken: string, accountId: string): Promise<MonzoWebhook[]> {
    const query = new URLSearchParams({ account_id: accountId });
    return webhooksSchema.parse(await this.get({ accessToken, path: '/webhooks', query })).webhooks;
  }

  public async registerWebhook({
    accessToken,
    accountId,
    url,
  }: {
    accessToken: string;
    accountId: string;
    url: string;
  }): Promise<void> {
    await this.send('/webhooks', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body: new URLSearchParams({ account_id: accountId, url }).toString(),
    });
  }

  public async deleteWebhook(accessToken: string, webhookId: string): Promise<void> {
    await this.send(`/webhooks/${encodeURIComponent(webhookId)}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
    });
  }

  public async transactions({
    accessToken,
    accountId,
    since,
  }: TransactionsInput): Promise<MonzoTransaction[]> {
    const transactions: MonzoTransaction[] = [];
    const end = this.now() + MS_PER_DAY;
    for (let start = Date.parse(since); start < end; start += WINDOW_MS) {
      const before = new Date(Math.min(start + WINDOW_MS, end)).toISOString();
      transactions.push(
        ...(await this.transactionsBetween({
          accessToken,
          accountId,
          since: new Date(start).toISOString(),
          before,
        })),
      );
    }
    return transactions;
  }

  private async send(path: string, init: RequestInit): Promise<unknown> {
    const response = await this.fetch(`${this.apiUrl}${path}`, init);
    if (!response.ok) {
      throw new MonzoError(response.status, await response.text());
    }
    return response.json();
  }

  private async token(form: Record<string, string>): Promise<MonzoTokenResponse> {
    const answer = await this.send('/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        ...form,
      }).toString(),
    });
    return tokenSchema.parse(answer);
  }

  private get({
    accessToken,
    path,
    query,
  }: {
    accessToken: string;
    path: string;
    query: URLSearchParams;
  }): Promise<unknown> {
    return this.send(`${path}?${String(query)}`, {
      method: 'GET',
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
    });
  }

  private async transactionsBetween({
    accessToken,
    accountId,
    since,
    before,
  }: TransactionsInput & { before: string }) {
    const transactions: MonzoTransaction[] = [];
    let cursor: string | undefined = since;
    while (cursor !== undefined) {
      const query: URLSearchParams = new URLSearchParams({
        account_id: accountId,
        since: cursor,
        before,
        limit: String(PAGE_SIZE),
      });
      query.append('expand[]', 'merchant');
      const answer = await this.get({ accessToken, path: '/transactions', query });
      const { transactions: page } = transactionsSchema.parse(answer);
      transactions.push(...page);
      cursor = page.length < PAGE_SIZE ? undefined : page.at(-1)?.id;
    }
    return transactions;
  }
}
