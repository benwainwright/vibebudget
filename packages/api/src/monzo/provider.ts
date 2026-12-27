import { isForbidden, MonzoAccess } from './access.ts';
import { potPaymentsIn, type PotPayments } from './pot-payments.ts';
import { required, MS_PER_DAY, sum, type Minor, type Pot, hasText } from '@budget/core';
import { log, logEvent } from '#src/log.ts';
import { ApprovalPendingError } from '#src/errors.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import type { TokenStore } from '#src/token-store.ts';
import { MonzoError } from './monzo-error.ts';
import type { MonzoClient } from './client.ts';
import type { MonzoTransaction } from './types.ts';
import {
  accountName,
  isBooked,
  isCardPayment,
  isPending,
  isPotTransfer,
  isStuckPending,
  mapTransaction,
} from './mapping.ts';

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

export interface AccountReading {
  transactions: ImportedTransaction[];
  pending: ImportedTransaction[];
  balance: Minor;
}

const ACCESS_DAYS = 90;
const BEGINNING = '2015-01-01T00:00:00Z';
const PENDING_DAYS = 14;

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

interface MonzoProviderParts {
  client: MonzoClient;
  tokens: TokenStore;
  now?: () => number;
}

export interface ReadInput {
  accountId: string;
  dateFrom: string | undefined;
  linkId: string;
}

export class MonzoProvider {
  private readonly client: MonzoClient;
  private readonly access: MonzoAccess;
  private readonly now: () => number;

  public constructor({ client, tokens, now = Date.now }: MonzoProviderParts) {
    this.client = client;
    this.access = new MonzoAccess({ client, tokens, now });
    this.now = now;
  }

  public startLink(input: { reference: string; redirectUrl: string; now: Date }) {
    return {
      url: this.client.authorizeUrl({ redirectUri: input.redirectUrl, state: input.reference }),
      externalId: input.redirectUrl,
      accessExpiresAt: new Date(input.now.getTime() + ACCESS_DAYS * MS_PER_DAY).toISOString(),
      historyDays: ACCESS_DAYS,
    };
  }

  public async completeLink(input: {
    reference: string;
    externalId: string;
    code: string | undefined;
  }): Promise<{ externalId: string; accounts: LinkedMonzoAccount[] }> {
    const tokens = await this.access.begin(input);
    let accounts;
    try {
      accounts = await this.access.withToken(input.reference, (token) =>
        this.client.accounts(token),
      );
    } catch (error) {
      if (isForbidden(error)) {
        throw new ApprovalPendingError(
          'Open the Monzo app and allow access to your account, then press Continue.',
        );
      }
      throw error;
    }
    return {
      externalId: tokens.userId,
      accounts: accounts
        .filter((account) => account.closed !== true)
        .map((account) => ({
          externalId: account.id,
          name: accountName(account),
          currency: account.currency ?? 'GBP',
        })),
    };
  }

  public async read({ accountId, dateFrom, linkId }: ReadInput): Promise<AccountReading> {
    const since = hasText(dateFrom) ? `${dateFrom}T00:00:00Z` : BEGINNING;
    const [{ balance }, listed] = await this.access.whileApproved(linkId, (token) =>
      Promise.all([
        this.client.balance(token, accountId),
        this.client.transactions({ accessToken: token, accountId, since }),
      ]),
    );
    const stuckBefore = this.now() - PENDING_DAYS * MS_PER_DAY;
    const waiting = listed.filter(
      (transaction) => isPending(transaction) && Date.parse(transaction.created) >= stuckBefore,
    );
    const owed = waiting.filter((transaction) => transaction.amount < 0);
    const arriving = listed.filter(
      (transaction) =>
        isBooked(transaction) &&
        Date.parse(required(transaction.settled)) > this.now() &&
        transaction.amount > 0,
    );
    return {
      transactions: listed
        .filter(
          (transaction) =>
            isBooked(transaction) ||
            (isStuckPending(transaction, stuckBefore) && !isPotTransfer(transaction)),
        )
        .map((transaction) => mapTransaction(transaction)),
      pending: waiting
        .filter((transaction) => transaction.amount !== 0 && !isPotTransfer(transaction))
        .map((transaction) => mapTransaction(transaction)),
      balance:
        balance -
        sum(owed.map((transaction) => transaction.amount)) +
        sum(arriving.map((transaction) => transaction.amount)),
    };
  }

  public async accessToken(accountId: string, linkId: string): Promise<string> {
    return this.access.whileApproved(linkId, async (token) => {
      await this.client.balance(token, accountId);
      return token;
    });
  }

  public async mainBalance(accountId: string, linkId: string): Promise<number> {
    const { balance } = await this.access.whileApproved(linkId, (token) =>
      this.client.balance(token, accountId),
    );
    return balance;
  }

  public async pots(accountId: string, linkId: string): Promise<Pot[]> {
    const pots = await this.allPots(accountId, linkId);
    const kept = pots.filter((pot) => !pot.deleted);
    return kept.map(({ id, name, balance }) => ({ id, name, balance }));
  }

  public async allPots(accountId: string, linkId: string): Promise<(Pot & { deleted: boolean })[]> {
    const pots = await this.access.whileApproved(linkId, (token) =>
      this.client.pots(token, accountId),
    );
    const kept = pots.filter((pot) => !pot.deleted);
    if (kept.length === 0) {
      log.warn(
        { area: 'pots', accountId, listed: pots.length, deleted: pots.length - kept.length },
        'Monzo listed no pots in use',
      );
    }
    return pots.map(({ id, name, balance, deleted }) => ({ id, name, balance, deleted: deleted }));
  }

  public async potPayments({ pot, since, linkId }: PotPaymentsInput): Promise<PotPayments | null> {
    const transactions = await this.potTransactions({ pot, since, linkId });
    if (transactions === null) {
      return null;
    }
    const cards = transactions.filter((transaction) => isCardPayment(transaction));
    logEvent({
      area: 'sync',
      message: 'Read a pot’s own payments',
      details: {
        pot: pot.id,
        since,
        cardPayments: cards.length,
        leftOut: transactions
          .filter((transaction) => !isCardPayment(transaction))
          .map(({ scheme = null, amount }) => ({ scheme, amount })),
      },
    });
    return potPaymentsIn({
      cards,
      potId: pot.id,
      stuckBefore: this.now() - PENDING_DAYS * MS_PER_DAY,
    });
  }

  public async movePot({
    accountId,
    linkId,
    potId,
    amount,
    dedupeId,
  }: MovePotInput): Promise<void> {
    await this.access.whileApproved(linkId, (token) =>
      this.client.movePot(token, { potId, accountId, amount, dedupeId }),
    );
  }

  public async ensureWebhook({
    accountId,
    linkId,
    url,
  }: {
    accountId: string;
    linkId: string;
    url: string;
  }): Promise<WebhookChanges> {
    return this.access.whileApproved(linkId, async (token) => {
      const existing = await this.client.webhooks(token, accountId);
      const old = existing.filter(
        (candidate) => candidate.url !== url && candidate.url.includes(WEBHOOK_PATH),
      );
      for (const webhook of old) {
        await this.client.deleteWebhook(token, webhook.id);
      }
      const isAdded = existing.every((webhook) => webhook.url !== url);
      if (isAdded) {
        await this.client.registerWebhook({ accessToken: token, accountId, url });
      }
      return {
        found: existing.map((webhook) => webhook.url),
        removed: old.map((webhook) => webhook.url),
        added: isAdded,
      };
    });
  }

  private async potTransactions({
    pot,
    since,
    linkId,
  }: PotPaymentsInput): Promise<MonzoTransaction[] | null> {
    try {
      return await this.access.withToken(linkId, (token) =>
        this.client.transactions({ accessToken: token, accountId: pot.potAccountId, since }),
      );
    } catch (error) {
      if (!(error instanceof MonzoError)) {
        throw error;
      }
      const details = { pot: pot.id, status: error.status, code: error.code };
      logEvent({ area: 'sync', message: 'Monzo wouldn’t share a pot’s own payments', details });
      return null;
    }
  }
}
