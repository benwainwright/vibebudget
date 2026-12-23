import type { AccountReading, BankProvider } from '../bank-provider.ts';
import { DAY_MS } from '../bank-provider.ts';
import { BadRequestError } from '../errors.ts';
import type { GoCardlessClient } from './client.ts';
import { accountName, mapTransaction, pickBalance } from './mapping.ts';

/** Most banks allow 90 days of access before you must re-confirm consent. */
const DEFAULT_ACCESS_DAYS = 90;

export class GoCardlessProvider implements BankProvider {
  readonly id = 'gocardless' as const;

  constructor(private readonly client: GoCardlessClient) {}

  async institutions(country: string) {
    const institutions = await this.client.listInstitutions(country);
    return institutions.map((institution) => ({ id: institution.id, name: institution.name, logo: institution.logo }));
  }

  async startLink(input: { institutionId: string; reference: string; redirectUrl: string; now: Date }) {
    const institution = await this.client.getInstitution(input.institutionId);
    const historyDays = Number(institution.transaction_total_days) || 90;
    const accessDays = Math.min(DEFAULT_ACCESS_DAYS, Number(institution.max_access_valid_for_days ?? DEFAULT_ACCESS_DAYS));
    const agreement = await this.client.createAgreement({
      institutionId: input.institutionId,
      maxHistoricalDays: historyDays,
      accessValidForDays: accessDays,
    });
    const requisition = await this.client.createRequisition({
      institutionId: input.institutionId,
      agreementId: agreement.id,
      reference: input.reference,
      redirect: input.redirectUrl,
    });
    return {
      url: requisition.link,
      institutionName: institution.name,
      externalId: requisition.id,
      historyDays,
      accessExpiresAt: new Date(input.now.getTime() + agreement.access_valid_for_days * DAY_MS).toISOString(),
    };
  }

  async completeLink(input: { externalId: string; institutionName: string }) {
    const requisition = await this.client.getRequisition(input.externalId);
    if (requisition.status !== 'LN') {
      throw new BadRequestError(`The bank did not finish linking (status ${requisition.status}).`);
    }
    const accounts = [];
    for (const externalId of requisition.accounts) {
      const details = await this.client.getAccountDetails(externalId);
      accounts.push({
        externalId,
        name: accountName(input.institutionName, details),
        currency: details.account.currency ?? 'GBP',
      });
    }
    return { externalId: requisition.id, accounts };
  }

  async read(accountId: string, dateFrom: string | undefined): Promise<AccountReading> {
    const { transactions } = await this.client.getTransactions(accountId, dateFrom);
    const balance = pickBalance(await this.client.getBalances(accountId));
    return { transactions: transactions.booked.map(mapTransaction), pending: null, balance };
  }
}
