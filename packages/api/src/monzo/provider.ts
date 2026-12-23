import { sum, type Pot } from '@budget/core';
import type { BankProvider, PotPayments, WebhookChanges } from '../bank-provider.ts';
import { DAY_MS } from '../bank-provider.ts';
import { logEvent } from '../log.ts';
import { ApprovalPendingError, BadRequestError, ReconnectRequiredError } from '../errors.ts';
import type { OAuthTokens, TokenStore } from '../token-store.ts';
import { MonzoError, type MonzoClient, type MonzoTokenResponse, type MonzoTransaction } from './client.ts';
import {
  accountName,
  isBooked,
  isCardPayment,
  isPending,
  isPotTransfer,
  isStuckPending,
  mapTransaction,
  POT_TRANSFER_PAYEE,
} from './mapping.ts';

/** Where Monzo's webhooks arrive in the app, before the secret that proves they're ours. */
export const WEBHOOK_PATH = '/api/webhooks/monzo/';

export const MONZO_INSTITUTION = { id: 'monzo', name: 'Monzo', logo: '' };

/** Monzo makes you re-approve developer apps in the Monzo app every 90 days. */
const ACCESS_DAYS = 90;
/** Monzo's first transactions date from 2015, so this fetches everything. */
const BEGINNING = '2015-01-01T00:00:00Z';
/** Refresh access tokens a minute before they expire. */
const EXPIRY_MARGIN_MS = 60_000;
/** Card payments usually settle within a few days; look back far enough to find every pending one. */
const PENDING_LOOKBACK_DAYS = 14;

const isForbidden = (error: unknown) => error instanceof MonzoError && error.status === 403;

/**
 * Monzo through its own Developer API: free, for your own accounts only.
 *
 * Linking is OAuth: Monzo's sign-in page sends you back with a code, then you
 * approve access in the Monzo app. Access lasts 90 days before Monzo asks for
 * that approval again; syncing then fails with ReconnectRequiredError and the
 * app shows a Reconnect button.
 */
export class MonzoProvider implements BankProvider {
  readonly id = 'monzo' as const;
  readonly retiredPayee = POT_TRANSFER_PAYEE;

  constructor(
    private readonly client: MonzoClient,
    private readonly tokens: TokenStore,
    private readonly now: () => number = Date.now,
  ) {}

  async institutions(country: string) {
    return country.toUpperCase() === 'GB' ? [MONZO_INSTITUTION] : [];
  }

  async startLink(input: { institutionId: string; reference: string; redirectUrl: string; now: Date }) {
    if (input.institutionId !== MONZO_INSTITUTION.id) throw new BadRequestError(`Unknown bank "${input.institutionId}"`);
    return {
      url: this.client.authorizeUrl({ redirectUri: input.redirectUrl, state: input.reference }),
      institutionName: MONZO_INSTITUTION.name,
      // Monzo needs the redirect URL again to issue the token, so keep it until then.
      externalId: input.redirectUrl,
      accessExpiresAt: new Date(input.now.getTime() + ACCESS_DAYS * DAY_MS).toISOString(),
      historyDays: ACCESS_DAYS,
    };
  }

  private toTokens(response: MonzoTokenResponse): OAuthTokens {
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
      expiresAt: this.now() + response.expires_in * 1000,
      userId: response.user_id,
    };
  }

  async completeLink(input: { reference: string; externalId: string; code: string | undefined }) {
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

  async transactions(accountId: string, dateFrom: string | undefined, linkId: string) {
    const since = dateFrom ? `${dateFrom}T00:00:00Z` : BEGINNING;
    const transactions = await this.whileApproved(linkId, (token) => this.client.transactions(token, accountId, since));
    // A payment pending longer than the pending list looks back would otherwise never come in.
    const stuckBefore = this.now() - PENDING_LOOKBACK_DAYS * DAY_MS;
    return transactions
      .filter((transaction) => isBooked(transaction) || (isStuckPending(transaction, stuckBefore) && !isPotTransfer(transaction)))
      .map(mapTransaction);
  }

  /** Card payments from the last two weeks that haven't settled yet. */
  async pending(accountId: string, linkId: string) {
    const since = new Date(this.now() - PENDING_LOOKBACK_DAYS * DAY_MS).toISOString();
    const transactions = await this.whileApproved(linkId, (token) => this.client.transactions(token, accountId, since));
    return transactions
      .filter((transaction) => isPending(transaction) && transaction.amount !== 0 && !isPotTransfer(transaction))
      .map(mapTransaction);
  }

  /**
   * The account without its pots, which are accounts of their own, as the
   * app's ledger should have it. Monzo's balance already takes off pending
   * payments, which aren't imported until they settle, so they're added back.
   * Money on its way in that Monzo already counts as settled, such as a move
   * out of a savings pot that completes on a later day, is imported but not
   * in Monzo's balance until it arrives, so it's added too. Money on its way
   * in that isn't settled is in neither.
   */
  async balance(accountId: string, linkId: string) {
    return this.whileApproved(linkId, async (token) => {
      const since = new Date(this.now() - PENDING_LOOKBACK_DAYS * DAY_MS).toISOString();
      const [balance, recent] = await Promise.all([
        this.client.balance(token, accountId),
        this.client.transactions(token, accountId, since),
      ]);
      const owed = recent.filter((transaction) => isPending(transaction) && transaction.amount < 0);
      const arriving = recent.filter(
        (transaction) => isBooked(transaction) && Date.parse(transaction.settled as string) > this.now() && transaction.amount > 0,
      );
      // To check how Monzo reports money moving out of pots, which its app shows greyed out until it arrives.
      const potMoves = recent.filter(
        (transaction) => isPotTransfer(transaction) && Date.parse(transaction.created) > this.now() - 2 * DAY_MS,
      );
      if (potMoves.length > 0)
        logEvent('sync', 'Recent Monzo pot moves', {
          balance: balance.balance,
          moves: potMoves.map(({ amount, created, settled }) => ({ amount, created, settled: settled ?? null })),
        });
      return balance.balance - sum(owed.map((transaction) => transaction.amount)) + sum(arriving.map((transaction) => transaction.amount));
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
      console.warn(`Monzo listed ${pots.length} pots for its account ${accountId}, ${pots.length - kept.length} of them deleted`);
    return pots.map(({ id, name, balance, deleted }) => ({ id, name, balance, deleted: Boolean(deleted) }));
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
    const stuckBefore = this.now() - PENDING_LOOKBACK_DAYS * DAY_MS;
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

  /** Calls Monzo with a valid access token, refreshing it when it has expired or is rejected. */
  private async withToken<T>(linkId: string, call: (accessToken: string) => Promise<T>): Promise<T> {
    let tokens = await this.tokens.load(linkId);
    if (!tokens) throw new ReconnectRequiredError('Monzo access is missing. Reconnect Monzo to keep syncing.');
    if (tokens.expiresAt - EXPIRY_MARGIN_MS <= this.now()) tokens = await this.refresh(linkId, tokens);
    try {
      return await call(tokens.accessToken);
    } catch (error) {
      if (!(error instanceof MonzoError && error.status === 401)) throw error;
      return call((await this.refresh(linkId, tokens)).accessToken);
    }
  }

  private async refresh(linkId: string, tokens: OAuthTokens): Promise<OAuthTokens> {
    let refreshed: OAuthTokens;
    try {
      refreshed = this.toTokens(await this.client.refresh(tokens.refreshToken));
    } catch (error) {
      if (error instanceof MonzoError && (error.status === 400 || error.status === 401)) {
        throw new ReconnectRequiredError('Monzo access has ended. Reconnect Monzo to keep syncing.');
      }
      throw error;
    }
    await this.tokens.save(linkId, refreshed);
    return refreshed;
  }
}
