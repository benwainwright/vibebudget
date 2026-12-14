import { INCOME_CATEGORY_ID, sum, toIsoDate, type Institution } from '@budget/core';
import { BadRequestError, NotFoundError } from './errors.ts';
import type { GoCardlessClient } from './gocardless/client.ts';
import { accountName, mapTransaction, pickBalance } from './gocardless/mapping.ts';
import type { Repository } from './repository.ts';

/** Most banks allow 90 days of access before you must re-confirm consent. */
const DEFAULT_ACCESS_DAYS = 90;
/** Re-fetch a few days before the last sync to catch transactions that booked late. */
const OVERLAP_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export interface SyncResult {
  accountId: string;
  imported: number;
  error?: string;
}

/** Links bank accounts through GoCardless and imports their transactions. */
export class BankService {
  constructor(
    private readonly repository: Repository,
    private readonly gocardless: GoCardlessClient | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private client(): GoCardlessClient {
    if (!this.gocardless) {
      throw new BadRequestError(
        'Bank syncing is not set up. Set GOCARDLESS_SECRET_ID and GOCARDLESS_SECRET_KEY to enable it.',
      );
    }
    return this.gocardless;
  }

  get enabled(): boolean {
    return this.gocardless !== null;
  }

  async institutions(country: string): Promise<Institution[]> {
    const institutions = await this.client().listInstitutions(country);
    return institutions
      .map((institution) => ({
        id: institution.id,
        name: institution.name,
        logo: institution.logo,
        transactionTotalDays: Number(institution.transaction_total_days),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Starts linking a bank. Returns the bank's consent page URL to send the user to. */
  async startLink(institutionId: string, redirectOrigin: string): Promise<{ link: string }> {
    const client = this.client();
    const institution = await client.getInstitution(institutionId);
    const historyDays = Number(institution.transaction_total_days) || 90;
    const accessDays = Math.min(DEFAULT_ACCESS_DAYS, Number(institution.max_access_valid_for_days ?? DEFAULT_ACCESS_DAYS));
    const agreement = await client.createAgreement({
      institutionId,
      maxHistoricalDays: historyDays,
      accessValidForDays: accessDays,
    });
    const reference = crypto.randomUUID();
    const requisition = await client.createRequisition({
      institutionId,
      agreementId: agreement.id,
      reference,
      redirect: new URL('/bank/callback', redirectOrigin).toString(),
    });
    await this.repository.createBankLink({
      id: reference,
      requisitionId: requisition.id,
      institutionId,
      institutionName: institution.name,
      status: 'pending',
      historyDays,
      accessExpiresAt: new Date(this.now().getTime() + agreement.access_valid_for_days * DAY).toISOString(),
    });
    return { link: requisition.link };
  }

  /**
   * Called when the bank redirects back to us. Creates (or re-links) an
   * account for every bank account the user shared, and imports its history.
   */
  async completeLink(reference: string): Promise<{ accountIds: string[] }> {
    const client = this.client();
    const link = await this.repository.getBankLink(reference);
    const requisition = await client.getRequisition(link.requisitionId);
    if (requisition.status !== 'LN') {
      await this.repository.updateBankLink(reference, { status: 'failed' });
      throw new BadRequestError(`The bank did not finish linking (status ${requisition.status}).`);
    }
    const accountIds: string[] = [];
    for (const externalId of requisition.accounts) {
      const details = await client.getAccountDetails(externalId);
      const accountId = await this.repository.createLinkedAccount({
        name: accountName(link.institutionName, details),
        currency: details.account.currency ?? 'GBP',
        bankLinkId: link.id,
        externalId,
      });
      accountIds.push(accountId);
    }
    await this.repository.updateBankLink(reference, { status: 'linked' });
    for (const accountId of accountIds) {
      await this.syncAccount(accountId);
    }
    return { accountIds };
  }

  /** Imports new transactions for one linked account. */
  async syncAccount(accountId: string): Promise<SyncResult> {
    const client = this.client();
    const account = (await this.repository.linkedAccounts()).find((candidate) => candidate.id === accountId);
    if (!account) throw new NotFoundError('Linked account', accountId);

    const firstSync = account.lastSyncedAt === null;
    const dateFrom = firstSync
      ? undefined
      : toIsoDate(new Date(new Date(account.lastSyncedAt as string).getTime() - OVERLAP_DAYS * DAY));
    const result = await client.getTransactions(account.externalId, dateFrom);
    const memory = await this.repository.payeeCategories();
    const booked = result.transactions.booked.map(mapTransaction).map((transaction) => ({
      ...transaction,
      categoryId: memory.get(transaction.payee.toLowerCase()) ?? null,
    }));

    if (firstSync) {
      // Record what was in the account before the imported history began, so
      // the balance matches the bank and that money becomes Ready to Assign.
      const balance = pickBalance(await client.getBalances(account.externalId));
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
