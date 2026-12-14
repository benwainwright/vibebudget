import { INCOME_CATEGORY_ID, sum, toIsoDate, type BankProviderId, type Institution } from '@budget/core';
import { DAY_MS, type BankProvider } from './bank-provider.ts';
import { BadRequestError, NotFoundError } from './errors.ts';
import type { Repository } from './repository.ts';

/** Re-fetch a few days before the last sync to catch transactions that booked late. */
const OVERLAP_DAYS = 7;

export interface SyncResult {
  accountId: string;
  imported: number;
  error?: string;
}

/**
 * Links bank accounts through an open-banking provider (Enable Banking or
 * GoCardless) and imports their transactions. Each link remembers which
 * provider made it, so accounts keep syncing if you switch providers later.
 */
export class BankService {
  private readonly providers: Map<BankProviderId, BankProvider>;

  constructor(
    private readonly repository: Repository,
    providers: readonly BankProvider[],
    private readonly now: () => Date = () => new Date(),
  ) {
    this.providers = new Map(providers.map((provider) => [provider.id, provider]));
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
          : 'Bank syncing is not set up. Set ENABLE_BANKING_APPLICATION_ID and ENABLE_BANKING_PRIVATE_KEY (or the GoCardless equivalents) to enable it.',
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
        externalId: link.requisitionId,
        institutionName: link.institutionName,
        code,
      });
    } catch (error) {
      await this.repository.updateBankLink(reference, { status: 'failed' });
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
    const booked = (await provider.transactions(account.externalId, dateFrom)).map((transaction) => ({
      ...transaction,
      categoryId: memory.get(transaction.payee.toLowerCase()) ?? null,
    }));

    if (firstSync) {
      // Record what was in the account before the imported history began, so
      // the balance matches the bank and that money becomes Ready to Assign.
      const balance = await provider.balance(account.externalId);
      const opening = balance === null ? 0 : balance - sum(booked.map((transaction) => transaction.amount));
      if (opening !== 0) {
        const earliest = booked.map((transaction) => transaction.date).sort()[0] ?? toIsoDate(this.now());
        booked.push({
          importId: 'starting-balance',
          date: earliest,
          amount: opening,
          payee: 'Starting balance',
          memo: '',
          categoryId: INCOME_CATEGORY_ID,
        });
      }
    }

    const imported = await this.repository.importTransactions(accountId, booked);
    await this.repository.markSynced(accountId, this.now().toISOString());
    return { accountId, imported };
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
