import {
  INCOME_CATEGORY_ID,
  sum,
  toIsoDate,
  type BankProviderId,
  type Institution,
  type Minor,
  type Pot,
  type PotMovement,
} from '@budget/core';
import { Automation } from './automation.ts';
import { DAY_MS, type BankProvider, type WebhookChanges } from './bank-provider.ts';
import { ApprovalPendingError, BadRequestError, NotFoundError, ReconnectRequiredError } from './errors.ts';
import { STARTING_BALANCE_ID, type ImportedTransaction, type LinkedAccount, type Repository } from './repository.ts';

/**
 * Re-fetch this far before the last sync to catch transactions that booked
 * late. Banks date a card payment when it was made, but only send it once it
 * settles, which can take a couple of weeks (hotels, car hire); anything
 * already imported is skipped, so a long look-back costs nothing but time.
 */
export const OVERLAP_DAYS = 35;

export interface SyncResult {
  accountId: string;
  imported: number;
  /** How many of the new transactions are income: categorised as income, or matched to your salary. Left out when none. */
  income?: number;
  error?: string;
}

/**
 * Links bank accounts through an open-banking provider (Monzo, Enable Banking
 * or GoCardless) and imports their transactions. Each link remembers which
 * provider made it, so accounts keep syncing if you switch providers later.
 */
export class BankService {
  private readonly providers: Map<BankProviderId, BankProvider>;
  private readonly automation: Automation;

  constructor(
    private readonly repository: Repository,
    providers: readonly BankProvider[],
    private readonly now: () => Date = () => new Date(),
  ) {
    this.providers = new Map(providers.map((provider) => [provider.id, provider]));
    this.automation = new Automation(repository);
  }

  /** The configured providers, the default first. */
  get providerIds(): BankProviderId[] {
    return [...this.providers.keys()];
  }

  get enabled(): boolean {
    return this.providers.size > 0;
  }

  private provider(id?: BankProviderId): BankProvider {
    const provider = id ? this.providers.get(id) : this.providers.values().next().value;
    if (!provider) {
      throw new BadRequestError(
        id
          ? `Bank syncing through ${id} is not set up.`
          : 'Bank syncing is not set up. Set MONZO_CLIENT_ID and MONZO_CLIENT_SECRET (or the Enable Banking or GoCardless equivalents) to enable it.',
      );
    }
    return provider;
  }

  async institutions(country: string, providerId?: BankProviderId): Promise<Institution[]> {
    const institutions = await this.provider(providerId).institutions(country);
    return institutions.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Starts linking a bank. Returns the bank's consent page URL to send the user to. */
  async startLink(institutionId: string, redirectOrigin: string, providerId?: BankProviderId): Promise<{ link: string }> {
    const provider = this.provider(providerId);
    const reference = crypto.randomUUID();
    const started = await provider.startLink({
      institutionId,
      reference,
      redirectUrl: new URL('/bank/callback', redirectOrigin).toString(),
      now: this.now(),
    });
    await this.repository.createBankLink({
      id: reference,
      provider: provider.id,
      requisitionId: started.externalId,
      institutionId,
      institutionName: started.institutionName,
      status: 'pending',
      historyDays: started.historyDays,
      accessExpiresAt: started.accessExpiresAt,
    });
    return { link: started.url };
  }

  /**
   * Called when the bank redirects back to us. Creates (or re-links) an
   * account for every bank account the user shared, and imports its history.
   */
  async completeLink(reference: string, code?: string): Promise<{ accountIds: string[] }> {
    const link = await this.repository.getBankLink(reference);
    const provider = this.provider(link.provider);
    let completed;
    try {
      completed = await provider.completeLink({
        reference,
        externalId: link.requisitionId,
        institutionName: link.institutionName,
        code,
      });
    } catch (error) {
      // Waiting for approval in the banking app isn't a failure: the user retries.
      if (!(error instanceof ApprovalPendingError)) await this.repository.updateBankLink(reference, { status: 'failed' });
      throw error;
    }
    const accountIds: string[] = [];
    for (const account of completed.accounts) {
      accountIds.push(await this.repository.createLinkedAccount({ ...account, bankLinkId: link.id }));
    }
    await this.repository.updateBankLink(reference, { status: 'linked', requisitionId: completed.externalId });
    for (const accountId of accountIds) {
      await this.syncAccount(accountId);
    }
    return { accountIds };
  }

  /** Imports new transactions for one linked account. */
  async syncAccount(accountId: string): Promise<SyncResult> {
    const account = (await this.repository.linkedAccounts()).find((candidate) => candidate.id === accountId);
    if (!account) throw new NotFoundError('Linked account', accountId);
    const provider = this.provider(account.provider);

    const firstSync = account.lastSyncedAt === null;
    const dateFrom = firstSync
      ? undefined
      : toIsoDate(new Date(new Date(account.lastSyncedAt as string).getTime() - OVERLAP_DAYS * DAY_MS));
    const memory = await this.repository.payeeCategories();
    const fetched = await this.whileLinked(account.bankLinkId, () =>
      provider.transactions(account.externalId, dateFrom, account.bankLinkId),
    );
    // Rules and recurring transactions first, then the category last used for the payee.
    const booked = await this.automation.forImport(
      accountId,
      fetched,
      (transaction) => memory.get(transaction.payee.toLowerCase()) ?? null,
    );

    // Kept so the app can show when its balance and the bank's disagree.
    const balance = await this.whileLinked(account.bankLinkId, () => provider.balance(account.externalId, account.bankLinkId));
    if (firstSync) {
      // Record what was in the account before the imported history began, so
      // the balance matches the bank and that money becomes Ready to Assign.
      const opening = balance === null ? 0 : balance - sum(booked.map((transaction) => transaction.amount));
      if (opening !== 0) {
        const earliest = booked.map((transaction) => transaction.date).sort()[0] ?? toIsoDate(this.now());
        booked.push({
          importId: STARTING_BALANCE_ID,
          date: earliest,
          amount: opening,
          payee: 'Starting balance',
          memo: '',
          categoryId: INCOME_CATEGORY_ID,
          recurringId: null,
        });
      }
    }

    // A category chosen while a payment was pending goes with it when it settles.
    const chosen = await this.repository.pendingChoices(accountId);
    for (const [index, transaction] of booked.entries()) {
      const choice = chosen.get(transaction.importId);
      if (choice) booked[index] = { ...transaction, ...choice };
    }
    const added = new Set(await this.repository.importNew(accountId, booked));
    if (provider.pending) {
      const pending = await this.whileLinked(account.bankLinkId, () =>
        (provider.pending as NonNullable<typeof provider.pending>)(account.externalId, account.bankLinkId),
      );
      // Rules, scheduled transactions and payee memory apply to them as they will once they settle.
      await this.repository.replacePending(
        accountId,
        await this.automation.forImport(accountId, pending, (transaction) => memory.get(transaction.payee.toLowerCase()) ?? null),
      );
    }
    if (!firstSync && provider.retiredPayee) await this.removeRetired(account, provider, provider.retiredPayee);
    await this.repository.markSynced(accountId, this.now().toISOString(), balance);
    // A first sync brings in history, not new income.
    const income = firstSync ? 0 : await this.countIncome(booked, added);
    return { accountId, imported: added.size, ...(income > 0 ? { income } : {}) };
  }

  /**
   * Removes transactions an earlier version imported that are now left out,
   * then corrects the starting balance so the account matches the bank again.
   */
  private async removeRetired(account: LinkedAccount, provider: BankProvider, payee: string): Promise<void> {
    if ((await this.repository.deleteImportedByPayee(account.id, payee)) === 0) return;
    const { balance } = await this.repository.getAccount(account.id);
    // Banks with retired payees (Monzo) always report a balance.
    const bankBalance = (await this.whileLinked(account.bankLinkId, () =>
      provider.balance(account.externalId, account.bankLinkId),
    )) as Minor;
    if (bankBalance !== balance) await this.repository.adjustStartingBalance(account.id, bankBalance - balance, toIsoDate(this.now()));
  }

  /** The linked account and bank behind an account with pots. */
  private async withPots(accountId: string) {
    const account = (await this.repository.linkedAccounts()).find((candidate) => candidate.id === accountId);
    const provider = account ? this.providers.get(account.provider) : undefined;
    if (!account || !provider?.pots || !provider.movePot || !provider.mainBalance || !provider.potActivity) {
      throw new BadRequestError('That account has no pots the app can use.');
    }
    return {
      account,
      pots: provider.pots.bind(provider),
      potActivity: provider.potActivity.bind(provider),
      movePot: provider.movePot.bind(provider),
      mainBalance: provider.mainBalance.bind(provider),
    };
  }

  /** Linked accounts whose bank has pots. */
  async potAccountIds(): Promise<string[]> {
    return (await this.repository.linkedAccounts())
      .filter((account) => this.providers.get(account.provider)?.pots)
      .map((account) => account.id);
  }

  async pots(accountId: string): Promise<Pot[]> {
    const { account, pots } = await this.withPots(accountId);
    return this.whileLinked(account.bankLinkId, () => pots(account.externalId, account.bankLinkId));
  }

  /** A pot, and the money moved into and out of it recently. */
  async potActivity(accountId: string, potId: string): Promise<{ pot: Pot; movements: PotMovement[] }> {
    const { account, pots, potActivity } = await this.withPots(accountId);
    return this.whileLinked(account.bankLinkId, async () => {
      const pot = (await pots(account.externalId, account.bankLinkId)).find((candidate) => candidate.id === potId);
      if (!pot) throw new NotFoundError('Pot', potId);
      return { pot, movements: await potActivity(account.externalId, account.bankLinkId, potId) };
    });
  }

  /** What is in an account with pots outside them, available to spend. */
  async mainBalance(accountId: string): Promise<Minor> {
    const { account, mainBalance } = await this.withPots(accountId);
    return this.whileLinked(account.bankLinkId, () => mainBalance(account.externalId, account.bankLinkId));
  }

  /** Moves money into a pot (a positive amount) or out of it (negative). */
  async movePot(accountId: string, potId: string, amount: Minor, dedupeId: string): Promise<void> {
    const { account, movePot } = await this.withPots(accountId);
    await this.whileLinked(account.bankLinkId, () => movePot(account.externalId, account.bankLinkId, potId, amount, dedupeId));
  }

  /** Runs a provider call, marking the link expired if the provider says access has lapsed. */
  private async whileLinked<T>(linkId: string, call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ReconnectRequiredError) await this.repository.updateBankLink(linkId, { status: 'expired' });
      throw error;
    }
  }

  /** Syncs the linked account a bank knows as `externalId`, or does nothing when there's no such account. */
  /**
   * Records one transaction the bank sent with a webhook, categorised as a
   * sync would: as pending until it settles, then in the ledger, taking the
   * category chosen while it was pending. Recording it again changes nothing.
   */
  async recordFromBank(accountId: string, payment: ImportedTransaction, settled: boolean): Promise<SyncResult> {
    const memory = await this.repository.payeeCategories();
    const [categorised] = (await this.automation.forImport(
      accountId,
      [payment],
      (transaction) => memory.get(transaction.payee.toLowerCase()) ?? null,
    )) as [ImportedTransaction];
    if (!settled) {
      await this.repository.savePending(accountId, categorised);
      return { accountId, imported: 0 };
    }
    const booked = { ...categorised, ...(await this.repository.pendingChoices(accountId)).get(payment.importId) };
    const added = new Set(await this.repository.importNew(accountId, [booked]));
    await this.repository.removePending(accountId, payment.importId);
    const income = await this.countIncome([booked], added);
    return { accountId, imported: added.size, ...(income > 0 ? { income } : {}) };
  }

  /** How many of the transactions just added are income: categorised as income, or matched to your salary. */
  private async countIncome(booked: readonly ImportedTransaction[], added: ReadonlySet<string>): Promise<number> {
    const salaries = new Set(
      (await this.repository.listRecurring()).filter((schedule) => schedule.isSalary).map((schedule) => schedule.id),
    );
    return booked.filter(
      (transaction) =>
        added.has(transaction.importId) &&
        (transaction.categoryId === INCOME_CATEGORY_ID || salaries.has(transaction.recurringId as string)),
    ).length;
  }

  /**
   * Asks each bank that can to send new transactions to `url` as they happen.
   * One account failing doesn't stop the rest; the daily sync catches up.
   */
  async ensureWebhooks(url: string): Promise<({ accountId: string; error?: string } & Partial<WebhookChanges>)[]> {
    const results: ({ accountId: string; error?: string } & Partial<WebhookChanges>)[] = [];
    for (const account of await this.repository.linkedAccounts()) {
      const provider = this.providers.get(account.provider);
      if (!provider?.ensureWebhook) continue;
      try {
        const changes = await this.whileLinked(account.bankLinkId, () =>
          (provider.ensureWebhook as NonNullable<typeof provider.ensureWebhook>)(account.externalId, account.bankLinkId, url),
        );
        results.push({ accountId: account.id, ...changes });
      } catch (error) {
        results.push({ accountId: account.id, error: (error as Error).message });
      }
    }
    return results;
  }

  /** Syncs every linked account. One failing account does not stop the rest. */
  async syncAll(): Promise<SyncResult[]> {
    const results: SyncResult[] = [];
    for (const account of await this.repository.linkedAccounts()) {
      try {
        results.push(await this.syncAccount(account.id));
      } catch (error) {
        results.push({ accountId: account.id, imported: 0, error: (error as Error).message });
      }
    }
    return results;
  }
}
