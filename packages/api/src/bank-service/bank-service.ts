import type { Minor, Pot } from '@budget/core';
import { Automation } from '../automation/index.ts';
import type { WatchedAccount } from '../bank-watch/index.ts';
import { messageOf } from '../errors.ts';
import type { MonzoProvider } from '../monzo/provider.ts';
import type { ImportedTransaction, LinkedAccount, Repository } from '../repository/index.ts';
import { AccountSync } from './account-sync.ts';
import { LinkedMonzo } from './linked-monzo.ts';
import { Linking } from './linking.ts';
import { PotAccounts } from './pot-accounts.ts';
import { PotPaymentsImport } from './pot-payments.ts';
import type { SyncOptions, SyncResult, WebhookResult } from './types.ts';
import { WebhookPayments } from './webhook-payment.ts';

/**
 * Links Monzo accounts and imports their transactions. Without Monzo, when no
 * client for it is set up, nothing can be linked or synced.
 */
export class BankService {
  private readonly linked: LinkedMonzo;
  private readonly linking: Linking;
  private readonly accountSync: AccountSync;
  private readonly potPayments: PotPaymentsImport;
  private readonly webhookPayments: WebhookPayments;

  constructor(
    private readonly repository: Repository,
    monzo: MonzoProvider | null,
    now: () => Date = () => new Date(),
  ) {
    const automation = new Automation(repository);
    this.linked = new LinkedMonzo(repository, monzo);
    this.linking = new Linking(repository, this.linked, now);
    this.potPayments = new PotPaymentsImport(repository, this.linked, automation, now);
    const potAccounts = new PotAccounts(repository, now);
    this.accountSync = new AccountSync(repository, this.linked, automation, potAccounts, this.potPayments, now);
    this.webhookPayments = new WebhookPayments(repository, automation);
  }

  get enabled(): boolean {
    return this.linked.monzo !== null;
  }

  /** Starts linking Monzo. Returns the address of its sign-in page to send the user to. */
  async startLink(redirectOrigin: string): Promise<{ link: string }> {
    return this.linking.start(redirectOrigin);
  }

  /**
   * Called when Monzo redirects back to us. Creates (or re-links) an
   * account for every one the user shared, and imports its history.
   */
  async completeLink(reference: string, code?: string): Promise<{ accountIds: string[] }> {
    const { accountIds } = await this.linking.complete(reference, code);
    for (const accountId of accountIds) await this.syncAccount(accountId);
    return { accountIds };
  }

  /** Imports new transactions for one linked account, and its pots'. */
  async syncAccount(accountId: string, options: SyncOptions = {}): Promise<SyncResult> {
    return this.accountSync.sync(accountId, options);
  }

  /** Syncs every linked account, or only some. One failing account does not stop the rest. */
  async syncAll({ only, ...options }: SyncOptions & { only?: readonly string[] } = {}): Promise<SyncResult[]> {
    const results: SyncResult[] = [];
    for (const { id } of await this.repository.bankLinks.linkedAccounts()) {
      if (only && !only.includes(id)) continue;
      results.push(
        await this.syncAccount(id, options).catch((error: unknown) => ({ accountId: id, imported: 0, error: messageOf(error) })),
      );
    }
    return results;
  }

  /**
   * Brings in payments made from an account's pots without a full sync, such as
   * before moving money, so what a pot has spent isn't put back into it.
   * Returns how many are new.
   */
  async syncPotPayments(accountId: string): Promise<number> {
    const { account } = await this.linked.withPots(accountId);
    const [pots, oldestPending] = await Promise.all([this.repository.pots.potAccounts(accountId), this.repository.pending.oldestPending()]);
    return (await this.potPayments.import({ account, pots, oldestPending, quick: account.lastSyncedAt !== null })).imported;
  }

  /** The linked accounts, any of which can have pots. */
  async potAccountIds(): Promise<string[]> {
    return (await this.linked.accounts()).map((account) => account.id);
  }

  /** Linked accounts with pots of their own: the bank says when anything else is paid, but not when a pot pays by card. */
  async accountsWithPots(): Promise<LinkedAccount[]> {
    const accounts = await this.linked.accounts();
    const potCounts = await Promise.all(accounts.map(async ({ id }) => (await this.repository.pots.potAccounts(id)).size));
    return accounts.filter((_, index) => potCounts[index] !== 0);
  }

  /** The bank's name for accounts and the access to ask about them, so the quick sync can without the database. */
  async watched(accounts: readonly LinkedAccount[]): Promise<WatchedAccount[]> {
    return Promise.all(
      accounts.map(async ({ externalId, bankLinkId }) => ({
        externalId,
        accessToken: await this.linked.require().accessToken(externalId, bankLinkId),
      })),
    );
  }

  async pots(accountId: string): Promise<Pot[]> {
    const { account, monzo } = await this.linked.withPots(accountId);
    return this.linked.ask(account.bankLinkId, () => monzo.pots(account.externalId, account.bankLinkId));
  }

  /** What is in an account with pots outside them, available to spend. */
  async mainBalance(accountId: string): Promise<Minor> {
    const { account, monzo } = await this.linked.withPots(accountId);
    return this.linked.ask(account.bankLinkId, () => monzo.mainBalance(account.externalId, account.bankLinkId));
  }

  /** Moves money into a pot (a positive amount) or out of it (negative). */
  async movePot(accountId: string, potId: string, amount: Minor, dedupeId: string): Promise<void> {
    const { account, monzo } = await this.linked.withPots(accountId);
    await this.linked.ask(account.bankLinkId, () => monzo.movePot(account.externalId, account.bankLinkId, potId, amount, dedupeId));
  }

  /**
   * Records one transaction the bank sent with a webhook, categorised as a
   * sync would: as pending until it settles, then in the ledger, taking the
   * category chosen while it was pending. Recording it again changes nothing.
   * Null when it has to wait for the next sync.
   */
  async recordFromBank(accountId: string, payment: ImportedTransaction, settled: boolean): Promise<SyncResult | null> {
    return this.webhookPayments.record(accountId, payment, settled);
  }

  /**
   * Asks Monzo to send each account's new transactions to `url` as they happen.
   * One account failing doesn't stop the rest; the daily sync catches up.
   */
  async ensureWebhooks(url: string): Promise<WebhookResult[]> {
    const results: WebhookResult[] = [];
    for (const account of await this.linked.accounts()) results.push(await this.ensureWebhook(account, url));
    return results;
  }

  private async ensureWebhook({ id, externalId, bankLinkId }: LinkedAccount, url: string): Promise<WebhookResult> {
    try {
      const changes = await this.linked.ask(bankLinkId, () => this.linked.require().ensureWebhook(externalId, bankLinkId, url));
      return { accountId: id, ...changes };
    } catch (error) {
      return { accountId: id, error: messageOf(error) };
    }
  }
}
