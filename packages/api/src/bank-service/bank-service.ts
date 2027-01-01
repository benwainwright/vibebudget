import { getMessage } from '@budget/core';
import { attempt } from '#src/attempt.ts';
import type { Minor, Pot } from '@budget/core';
import { Automation } from '#src/automation/automation.ts';
import type { WatchedAccount } from '#src/bank-watch/bank-watch.ts';
import type { MonzoProvider } from '#src/monzo/provider.ts';
import type { ImportedTransaction, LinkedAccount } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';
import { AccountSync } from './account-sync.ts';
import { LinkedMonzo } from './linked-monzo.ts';
import { Linking } from './linking.ts';
import { PotAccounts } from './pot-accounts.ts';
import { PotPaymentsImport } from './pot-payments.ts';
import { buildIncomeResult } from './income.ts';
import type { IncomeArrived, SyncOptions, SyncResult, WebhookResult } from './types.ts';
import { WebhookPayments } from './webhook-payment.ts';

interface BankServiceParts {
  repository: Repository;
  monzo: MonzoProvider | null;
  now?: () => Date;
}

interface MovePotInput {
  accountId: string;
  potId: string;
  amount: Minor;
  dedupeId: string;
}

interface RecordFromBankInput {
  accountId: string;
  payment: ImportedTransaction;
  settled: boolean;
}

export class BankService {
  private readonly linked: LinkedMonzo;
  private readonly linking: Linking;
  private readonly accountSync: AccountSync;
  private readonly potPayments: PotPaymentsImport;
  private readonly webhookPayments: WebhookPayments;
  private readonly repository: Repository;

  public constructor({ repository, monzo, now = () => new Date() }: BankServiceParts) {
    this.repository = repository;
    const automation = new Automation(repository);
    this.linked = new LinkedMonzo(repository, monzo);
    this.linking = new Linking({ repository, linked: this.linked, now });
    this.potPayments = new PotPaymentsImport({ repository, linked: this.linked, automation, now });
    const potAccounts = new PotAccounts(repository, now);
    this.accountSync = new AccountSync({ repository, linked: this.linked, automation, potAccounts, potPayments: this.potPayments, now });
    this.webhookPayments = new WebhookPayments(repository, automation);
  }

  public get enabled(): boolean {
    return this.linked.monzo !== null;
  }

  public async startLink(redirectOrigin: string): Promise<{ link: string }> {
    return this.linking.start(redirectOrigin);
  }

  public async completeLink(reference: string, code?: string): Promise<{ accountIds: string[] }> {
    const { accountIds } = await this.linking.complete(reference, code);
    for (const accountId of accountIds) {
      await this.syncAccount(accountId);
    }
    return { accountIds };
  }

  public async syncAccount(accountId: string, options: SyncOptions = {}): Promise<SyncResult> {
    return this.accountSync.sync(accountId, options);
  }

  public async syncAll({ only, ...options }: { full?: boolean; only?: readonly string[] } = {}): Promise<SyncResult[]> {
    const results: SyncResult[] = [];
    const linkedAccounts = await this.repository.bankLinks.listLinkedAccounts();
    for (const { id } of linkedAccounts) {
      if (only && !only.includes(id)) {
        continue;
      }
      results.push(await this.syncKeepingIncome(id, options));
    }
    return results;
  }

  public async syncPotPayments(accountId: string): Promise<number> {
    const { account } = await this.linked.withPots(accountId);
    const [pots, waiting] = await Promise.all([this.repository.pots.findPotAccounts(accountId), this.repository.pending.listPending()]);
    const request = { account, pots, waiting, quick: account.lastSyncedAt !== null, areBillsKnown: false };
    const { imported } = await this.potPayments.import(request);
    return imported;
  }

  public async listPotAccountIds(): Promise<string[]> {
    const linkedAccounts = await this.linked.listAccounts();
    return linkedAccounts.map((account) => account.id);
  }

  public async listAccountsWithPots(): Promise<LinkedAccount[]> {
    const accounts = await this.linked.listAccounts();
    const potCounts = await Promise.all(
      accounts.map(async ({ id }) => {
        const { size } = await this.repository.pots.findPotAccounts(id);
        return size;
      }),
    );
    return accounts.filter((_item, index) => potCounts.at(index) !== 0);
  }

  public async listWatched(accounts: readonly LinkedAccount[]): Promise<WatchedAccount[]> {
    return Promise.all(
      accounts.map(async ({ externalId, bankLinkId }) => ({
        externalId,
        accessToken: await this.linked.require().getAccessToken(externalId, bankLinkId),
      })),
    );
  }

  public async listPots(accountId: string): Promise<Pot[]> {
    const { account, monzo } = await this.linked.withPots(accountId);
    return this.linked.ask(account.bankLinkId, () => monzo.listPots(account.externalId, account.bankLinkId));
  }

  public async getMainBalance(accountId: string): Promise<Minor> {
    const { account, monzo } = await this.linked.withPots(accountId);
    return this.linked.ask(account.bankLinkId, () => monzo.getMainBalance(account.externalId, account.bankLinkId));
  }

  public async movePot({ accountId, potId, amount, dedupeId }: MovePotInput): Promise<void> {
    const { account, monzo } = await this.linked.withPots(accountId);
    await this.linked.ask(account.bankLinkId, () =>
      monzo.movePot({ accountId: account.externalId, linkId: account.bankLinkId, potId, amount, dedupeId }),
    );
  }

  public async recordFromBank({ accountId, payment, settled }: RecordFromBankInput): Promise<SyncResult | null> {
    return this.webhookPayments.record({ accountId, payment, settled });
  }

  public async ensureWebhooks(url: string): Promise<WebhookResult[]> {
    const results: WebhookResult[] = [];
    const linkedAccounts = await this.linked.listAccounts();
    for (const account of linkedAccounts) {
      results.push(await this.ensureWebhook(account, url));
    }
    return results;
  }

  private async syncKeepingIncome(accountId: string, options: SyncOptions): Promise<SyncResult> {
    const arrived: IncomeArrived[] = [];
    const onIncome = (income: IncomeArrived[]) => {
      arrived.push(...income);
    };
    return attempt(
      () => this.syncAccount(accountId, { ...options, onIncome }),
      (error) => ({ accountId, imported: 0, ...buildIncomeResult(arrived), error: getMessage(error) }),
    );
  }

  private async ensureWebhook({ id, externalId, bankLinkId }: LinkedAccount, url: string): Promise<WebhookResult> {
    try {
      const changes = await this.linked.ask(bankLinkId, () =>
        this.linked.require().ensureWebhook({ accountId: externalId, linkId: bankLinkId, url }),
      );
      return { accountId: id, ...changes };
    } catch (error) {
      return { accountId: id, error: getMessage(error) };
    }
  }
}
