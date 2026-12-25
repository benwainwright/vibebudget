import { MS_PER_DAY, MS_PER_SECOND, sum, type Minor, type Pot } from '@budget/core';
import { HttpStatus } from '../http-status.ts';
import { logEvent } from '../log.ts';
import { ApprovalPendingError, BadRequestError, ReconnectRequiredError } from '../errors.ts';
import type { ImportedTransaction } from '../repository/index.ts';
import type { OAuthTokens, TokenStore } from '../token-store.ts';
import { MonzoError, type MonzoClient, type MonzoTokenResponse, type MonzoTransaction } from './client.ts';
import { accountName, isBooked, isCardPayment, isPending, isPotTransfer, isStuckPending, mapTransaction } from './mapping.ts';

/** Where Monzo's webhooks arrive in the app, before the secret that proves they're ours. */
export const WEBHOOK_PATH = '/api/webhooks/monzo/';

/** What a finished sign-in at Monzo shared. */
export interface LinkedMonzoAccount {
  externalId: string;
  name: string;
  currency: string;
}

/** What making sure of a webhook found at Monzo and changed. */
export interface WebhookChanges {
  /** The addresses Monzo was sending to before. */
  found: string[];
  /** Old addresses of this app's that were taken off. */
  removed: string[];
  /** Whether the address had to be added. */
  added: boolean;
}

/** Payments made straight from a pot, such as with a card of its own. */
export interface PotPayments {
  settled: ImportedTransaction[];
  pending: ImportedTransaction[];
}

/** What Monzo says about an account. */
export interface AccountReading {
  /** Booked transactions. */
  transactions: ImportedTransaction[];
  /** Card payments not settled yet. */
  pending: ImportedTransaction[];
  /** The booked balance. */
  balance: Minor;
}

/** Monzo makes you re-approve developer apps in the Monzo app every 90 days. */
const ACCESS_DAYS = 90;
/** Monzo's first transactions date from 2015, so this fetches everything. */
const BEGINNING = '2015-01-01T00:00:00Z';
/** Refresh access tokens a minute before they expire. */
const EXPIRY_MARGIN_MS = 60_000;
/** Card payments usually settle within a few days; one pending for longer than this never will. */
const PENDING_DAYS = 14;

const isForbidden = (error: unknown) => error instanceof MonzoError && error.status === HttpStatus.Forbidden;

/**
 * Monzo through its own Developer API: free, for your own accounts only.
 *
 * Linking is OAuth: Monzo's sign-in page sends you back with a code, then you
 * approve access in the Monzo app. Access lasts 90 days before Monzo asks for
 * that approval again; syncing then fails with ReconnectRequiredError and the
 * app shows a Reconnect button.
 */
export class MonzoProvider {
  constructor(
    private readonly client: MonzoClient,
    private readonly tokens: TokenStore,
    private readonly now: () => number = Date.now,
  ) {}

  /** Tokens kept from the last call. */
  private readonly held = new Map<string, OAuthTokens>();
  /** Refreshes under way: Monzo takes a refresh token once, so calls made together share one. */
  private readonly refreshing = new Map<string, Promise<OAuthTokens>>();

  /** Where to send someone to sign in at Monzo, and what to keep about the link until they're back. */
  startLink(input: { reference: string; redirectUrl: string; now: Date }) {
    return {
      url: this.client.authorizeUrl({ redirectUri: input.redirectUrl, state: input.reference }),
      // Monzo needs the redirect URL again to issue the token, so keep it until then.
      externalId: input.redirectUrl,
      accessExpiresAt: new Date(input.now.getTime() + ACCESS_DAYS * MS_PER_DAY).toISOString(),
      historyDays: ACCESS_DAYS,
    };
  }

  private toTokens(response: MonzoTokenResponse): OAuthTokens {
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
      expiresAt: this.now() + response.expires_in * MS_PER_SECOND,
      userId: response.user_id,
    };
  }

  /** Finishes linking once someone is back from Monzo, returning the accounts they shared. */
  async completeLink(input: {
    /** Our reference for the link. */
    reference: string;
    externalId: string;
    code: string | undefined;
  }): Promise<{ externalId: string; accounts: LinkedMonzoAccount[] }> {
    // A retry after approving in the app finds the tokens from the first attempt
    // (Monzo's codes only work once).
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

  /**
   * Everything a sync needs, from one list of the account's transactions,
   * optionally only from a date onwards, which has to be early enough to list
   * every payment still pending. `linkId` is our reference for the link the
   * account came from.
   *
   * The balance is the account's without its pots, which are accounts of their
   * own, as the app's ledger should have it. Monzo's already takes off pending
   * payments, which aren't imported until they settle, so they're added back.
   * Money on its way in that Monzo already counts as settled, such as a move
   * out of a savings pot that completes on a later day, is imported but not
   * in Monzo's balance until it arrives, so it's added too. Money on its way
   * in that isn't settled is in neither.
   */
  async read(accountId: string, dateFrom: string | undefined, linkId: string): Promise<AccountReading> {
    const since = dateFrom ? `${dateFrom}T00:00:00Z` : BEGINNING;
    const [{ balance }, listed] = await this.whileApproved(linkId, (token) =>
      Promise.all([this.client.balance(token, accountId), this.client.transactions(token, accountId, since)]),
    );
    // One pending for longer than card payments take would otherwise never come in.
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

  /** An access token Monzo has just taken, renewed if need be. */
  async accessToken(accountId: string, linkId: string): Promise<string> {
    return this.whileApproved(linkId, async (token) => {
      await this.client.balance(token, accountId);
      return token;
    });
  }

  /** What can be spent now: the balance outside the pots, after pending card payments. */
  async mainBalance(accountId: string, linkId: string): Promise<number> {
    return (await this.whileApproved(linkId, (token) => this.client.balance(token, accountId))).balance;
  }

  /** The account's pots, leaving out deleted ones. */
  async pots(accountId: string, linkId: string): Promise<Pot[]> {
    const kept = (await this.allPots(accountId, linkId)).filter((pot) => !pot.deleted);
    return kept.map(({ id, name, balance }) => ({ id, name, balance }));
  }

  /** Every pot the account has had, deleted ones too, since money may have moved through them. */
  async allPots(accountId: string, linkId: string): Promise<(Pot & { deleted: boolean })[]> {
    const pots = await this.whileApproved(linkId, (token) => this.client.pots(token, accountId));
    const kept = pots.filter((pot) => !pot.deleted);
    // To find out why pots sometimes vanish: whether Monzo sent none, or only deleted ones.
    if (kept.length === 0)
      console.warn(
        `Monzo listed ${String(pots.length)} pots for its account ${accountId}, ${String(pots.length - kept.length)} of them deleted`,
      );
    return pots.map(({ id, name, balance, deleted }) => ({ id, name, balance, deleted: deleted }));
  }

  /**
   * Card payments made from a pot. Monzo keeps these in an account behind the
   * pot, and neither lists them with the main account's nor sends webhooks for
   * them. Reading that account isn't documented, so Monzo refusing is no
   * reason to stop syncing or to ask you to reconnect. Only card payments are
   * taken from it: moves in and out of the pot, and the bills paid from it, are
   * listed with the main account's.
   */
  async potPayments(pot: { id: string; potAccountId: string }, since: string, linkId: string): Promise<PotPayments | null> {
    let transactions;
    try {
      transactions = await this.withToken(linkId, (token) => this.client.transactions(token, pot.potAccountId, since));
    } catch (error) {
      if (!(error instanceof MonzoError)) throw error;
      logEvent('sync', 'Monzo wouldn’t share a pot’s own payments', { pot: pot.id, status: error.status, code: error.code });
      return null;
    }
    const cards = transactions.filter(isCardPayment);
    logEvent('sync', 'Read a pot’s own payments', {
      pot: pot.id,
      since,
      cardPayments: cards.length,
      leftOut: transactions
        .filter((transaction) => !isCardPayment(transaction))
        .map(({ scheme, amount }) => ({ scheme: scheme ?? null, amount })),
    });
    const stuckBefore = this.now() - PENDING_DAYS * MS_PER_DAY;
    const map = (transaction: MonzoTransaction) => ({ ...mapTransaction(transaction), potId: pot.id });
    const settled = cards.filter((transaction) => isBooked(transaction) || isStuckPending(transaction, stuckBefore));
    const pending = cards.filter((transaction) => isPending(transaction) && transaction.amount !== 0 && !settled.includes(transaction));
    return { settled: settled.map(map), pending: pending.map(map) };
  }

  /** Moves money into a pot (a positive amount) or out of it (negative). */
  async movePot(accountId: string, linkId: string, potId: string, amount: number, dedupeId: string): Promise<void> {
    await this.whileApproved(linkId, (token) => this.client.movePot(token, { potId, accountId, amount, dedupeId }));
  }

  /**
   * Makes sure Monzo sends this account's new transactions to `url`, and only
   * there: webhooks this app made for an older address are removed.
   */
  async ensureWebhook(accountId: string, linkId: string, url: string): Promise<WebhookChanges> {
    return this.whileApproved(linkId, async (token) => {
      const existing = await this.client.webhooks(token, accountId);
      const old = existing.filter((candidate) => candidate.url !== url && candidate.url.includes(WEBHOOK_PATH));
      for (const webhook of old) await this.client.deleteWebhook(token, webhook.id);
      const added = !existing.some((webhook) => webhook.url === url);
      if (added) await this.client.registerWebhook(token, accountId, url);
      return { found: existing.map((webhook) => webhook.url), removed: old.map((webhook) => webhook.url), added };
    });
  }

  /** Runs a data call, turning Monzo's "no permission" into a request to reconnect. */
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

  /** Calls Monzo with a valid access token, renewing it when it has expired or is rejected. */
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

  /** Tokens to use instead of `old`, which no longer work. */
  private renew(linkId: string, old: OAuthTokens): Promise<OAuthTokens> {
    const underWay = this.refreshing.get(linkId);
    if (underWay) return underWay;
    const renewed = this.replace(linkId, old).finally(() => this.refreshing.delete(linkId));
    this.refreshing.set(linkId, renewed);
    return renewed;
  }

  private async replace(linkId: string, old: OAuthTokens): Promise<OAuthTokens> {
    // Another instance of the app may have refreshed them already, which ended the ones held here.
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
}
