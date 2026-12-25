import { MS_PER_DAY, MS_PER_SECOND, sum, type Minor, type Pot } from '@budget/core';
import { HttpStatus } from '../http-status.ts';
import { logEvent } from '../log.ts';
import { ApprovalPendingError, BadRequestError, ReconnectRequiredError } from '../errors.ts';
import type { ImportedTransaction } from '../repository/index.ts';
import type { OAuthTokens, TokenStore } from '../token-store.ts';
import { MonzoError, type MonzoClient, type MonzoTokenResponse, type MonzoTransaction } from './client.ts';
import { accountName, isBooked, isCardPayment, isPending, isPotTransfer, isStuckPending, mapTransaction } from './mapping.ts';

export const WEBHOOK_PATH = '/api/webhooks/monzo/';

export interface LinkedMonzoAccount {
  externalId: string;
  name: string;
  currency: string;
}

export interface WebhookChanges {
  found: string[];
  removed: string[];
  added: boolean;
}

export interface PotPayments {
  settled: ImportedTransaction[];
  pending: ImportedTransaction[];
}

export interface AccountReading {
  transactions: ImportedTransaction[];
  pending: ImportedTransaction[];
  balance: Minor;
}

const ACCESS_DAYS = 90;
const BEGINNING = '2015-01-01T00:00:00Z';
const EXPIRY_MARGIN_MS = 60_000;
const PENDING_DAYS = 14;

const isForbidden = (error: unknown) => error instanceof MonzoError && error.status === HttpStatus.Forbidden;

interface PotPaymentsInput {
  pot: { id: string; potAccountId: string };
  since: string;
  linkId: string;
}

interface MovePotInput {
  accountId: string;
  linkId: string;
  potId: string;
  amount: number;
  dedupeId: string;
}

export class MonzoProvider {
  private readonly held = new Map<string, OAuthTokens>();
  private readonly refreshing = new Map<string, Promise<OAuthTokens>>();

  constructor(
    private readonly client: MonzoClient,
    private readonly tokens: TokenStore,
    private readonly now: () => number = Date.now,
  ) {}

  private toTokens(response: MonzoTokenResponse): OAuthTokens {
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
      expiresAt: this.now() + response.expires_in * MS_PER_SECOND,
      userId: response.user_id,
    };
  }

  private async whileApproved<T>(linkId: string, call: (accessToken: string) => Promise<T>): Promise<T> {
    try {
      return await this.withToken(linkId, call);
    } catch (error) {
      if (isForbidden(error)) {
        throw new ReconnectRequiredError(
          'Monzo stopped sharing data: it asks you to re-approve access every 90 days. Reconnect Monzo to keep syncing.',
        );
      }
      throw error;
    }
  }

  private async withToken<T>(linkId: string, call: (accessToken: string) => Promise<T>): Promise<T> {
    let tokens = this.held.get(linkId) ?? (await this.stored(linkId));
    if (this.expired(tokens)) tokens = await this.renew(linkId, tokens);
    try {
      return await call(tokens.accessToken);
    } catch (error) {
      if (!(error instanceof MonzoError && error.status === HttpStatus.Unauthorized)) throw error;
      return call((await this.renew(linkId, tokens)).accessToken);
    }
  }

  private expired(tokens: OAuthTokens): boolean {
    return tokens.expiresAt - EXPIRY_MARGIN_MS <= this.now();
  }

  private async stored(linkId: string): Promise<OAuthTokens> {
    const tokens = await this.tokens.load(linkId);
    if (!tokens) throw new ReconnectRequiredError('Monzo access is missing. Reconnect Monzo to keep syncing.');
    this.held.set(linkId, tokens);
    return tokens;
  }

  private renew(linkId: string, old: OAuthTokens): Promise<OAuthTokens> {
    const underWay = this.refreshing.get(linkId);
    if (underWay) return underWay;
    const renewed = this.replace(linkId, old).finally(() => this.refreshing.delete(linkId));
    this.refreshing.set(linkId, renewed);
    return renewed;
  }

  private async replace(linkId: string, old: OAuthTokens): Promise<OAuthTokens> {
    const stored = await this.stored(linkId);
    if (stored.accessToken !== old.accessToken && !this.expired(stored)) return stored;
    let refreshed: OAuthTokens;
    try {
      refreshed = this.toTokens(await this.client.refresh(stored.refreshToken));
    } catch (error) {
      if (error instanceof MonzoError && (error.status === HttpStatus.BadRequest || error.status === HttpStatus.Unauthorized)) {
        throw new ReconnectRequiredError('Monzo access has ended. Reconnect Monzo to keep syncing.');
      }
      throw error;
    }
    await this.tokens.save(linkId, refreshed);
    this.held.set(linkId, refreshed);
    return refreshed;
  }

  startLink(input: { reference: string; redirectUrl: string; now: Date }) {
    return {
      url: this.client.authorizeUrl({ redirectUri: input.redirectUrl, state: input.reference }),
      externalId: input.redirectUrl,
      accessExpiresAt: new Date(input.now.getTime() + ACCESS_DAYS * MS_PER_DAY).toISOString(),
      historyDays: ACCESS_DAYS,
    };
  }

  async completeLink(input: {
    reference: string;
    externalId: string;
    code: string | undefined;
  }): Promise<{ externalId: string; accounts: LinkedMonzoAccount[] }> {
    let tokens = await this.tokens.load(input.reference);
    if (!tokens) {
      if (!input.code) throw new BadRequestError('Monzo did not send an authorisation code back.');
      tokens = this.toTokens(await this.client.exchangeCode({ code: input.code, redirectUri: input.externalId }));
      await this.tokens.save(input.reference, tokens);
    }
    let accounts;
    try {
      accounts = await this.withToken(input.reference, (token) => this.client.accounts(token));
    } catch (error) {
      if (isForbidden(error)) {
        throw new ApprovalPendingError('Open the Monzo app and allow access to your account, then press Continue.');
      }
      throw error;
    }
    return {
      externalId: tokens.userId,
      accounts: accounts
        .filter((account) => !account.closed)
        .map((account) => ({ externalId: account.id, name: accountName(account), currency: account.currency ?? 'GBP' })),
    };
  }

  async read(accountId: string, dateFrom: string | undefined, linkId: string): Promise<AccountReading> {
    const since = dateFrom ? `${dateFrom}T00:00:00Z` : BEGINNING;
    const [{ balance }, listed] = await this.whileApproved(linkId, (token) =>
      Promise.all([this.client.balance(token, accountId), this.client.transactions(token, accountId, since)]),
    );
    const stuckBefore = this.now() - PENDING_DAYS * MS_PER_DAY;
    const waiting = listed.filter((transaction) => isPending(transaction) && Date.parse(transaction.created) >= stuckBefore);
    const owed = waiting.filter((transaction) => transaction.amount < 0);
    const arriving = listed.filter(
      (transaction) => isBooked(transaction) && Date.parse(transaction.settled as string) > this.now() && transaction.amount > 0,
    );
    return {
      transactions: listed
        .filter((transaction) => isBooked(transaction) || (isStuckPending(transaction, stuckBefore) && !isPotTransfer(transaction)))
        .map(mapTransaction),
      pending: waiting.filter((transaction) => transaction.amount !== 0 && !isPotTransfer(transaction)).map(mapTransaction),
      balance: balance - sum(owed.map((transaction) => transaction.amount)) + sum(arriving.map((transaction) => transaction.amount)),
    };
  }

  async accessToken(accountId: string, linkId: string): Promise<string> {
    return this.whileApproved(linkId, async (token) => {
      await this.client.balance(token, accountId);
      return token;
    });
  }

  async mainBalance(accountId: string, linkId: string): Promise<number> {
    return (await this.whileApproved(linkId, (token) => this.client.balance(token, accountId))).balance;
  }

  async pots(accountId: string, linkId: string): Promise<Pot[]> {
    const kept = (await this.allPots(accountId, linkId)).filter((pot) => !pot.deleted);
    return kept.map(({ id, name, balance }) => ({ id, name, balance }));
  }

  async allPots(accountId: string, linkId: string): Promise<(Pot & { deleted: boolean })[]> {
    const pots = await this.whileApproved(linkId, (token) => this.client.pots(token, accountId));
    const kept = pots.filter((pot) => !pot.deleted);
    if (kept.length === 0)
      console.warn(
        `Monzo listed ${String(pots.length)} pots for its account ${accountId}, ${String(pots.length - kept.length)} of them deleted`,
      );
    return pots.map(({ id, name, balance, deleted }) => ({ id, name, balance, deleted: deleted }));
  }

  async potPayments({ pot, since, linkId }: PotPaymentsInput): Promise<PotPayments | null> {
    let transactions;
    try {
      transactions = await this.withToken(linkId, (token) => this.client.transactions(token, pot.potAccountId, since));
    } catch (error) {
      if (!(error instanceof MonzoError)) throw error;
      logEvent({
        area: 'sync',
        message: 'Monzo wouldn’t share a pot’s own payments',
        details: { pot: pot.id, status: error.status, code: error.code },
      });
      return null;
    }
    const cards = transactions.filter(isCardPayment);
    logEvent({
      area: 'sync',
      message: 'Read a pot’s own payments',
      details: {
        pot: pot.id,
        since,
        cardPayments: cards.length,
        leftOut: transactions
          .filter((transaction) => !isCardPayment(transaction))
          .map(({ scheme, amount }) => ({ scheme: scheme ?? null, amount })),
      },
    });
    const stuckBefore = this.now() - PENDING_DAYS * MS_PER_DAY;
    const map = (transaction: MonzoTransaction) => ({ ...mapTransaction(transaction), potId: pot.id });
    const settled = cards.filter((transaction) => isBooked(transaction) || isStuckPending(transaction, stuckBefore));
    const pending = cards.filter((transaction) => isPending(transaction) && transaction.amount !== 0 && !settled.includes(transaction));
    return { settled: settled.map(map), pending: pending.map(map) };
  }

  async movePot({ accountId, linkId, potId, amount, dedupeId }: MovePotInput): Promise<void> {
    await this.whileApproved(linkId, (token) => this.client.movePot(token, { potId, accountId, amount, dedupeId }));
  }

  async ensureWebhook({ accountId, linkId, url }: { accountId: string; linkId: string; url: string }): Promise<WebhookChanges> {
    return this.whileApproved(linkId, async (token) => {
      const existing = await this.client.webhooks(token, accountId);
      const old = existing.filter((candidate) => candidate.url !== url && candidate.url.includes(WEBHOOK_PATH));
      for (const webhook of old) await this.client.deleteWebhook(token, webhook.id);
      const isAdded = existing.every((webhook) => webhook.url !== url);
      if (isAdded) await this.client.registerWebhook({ accessToken: token, accountId, url });
      return { found: existing.map((webhook) => webhook.url), removed: old.map((webhook) => webhook.url), added: isAdded };
    });
  }
}
