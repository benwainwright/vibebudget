import type { AccountReading, BankProvider } from '../bank-provider.ts';
import { DAY_MS } from '../bank-provider.ts';
import { BadRequestError } from '../errors.ts';
import type { EnableBankingClient } from './client.ts';
import { accountName, isBooked, mapTransaction, pickBalance } from './mapping.ts';

/** Enable Banking allows consents of up to 180 days for most banks. */
const MAX_ACCESS_DAYS = 180;

/** Enable Banking identifies a bank by its name and country, so our institution ids combine them. */
export const institutionId = (country: string, name: string) => `${country.toUpperCase()}:${name}`;

function parseInstitutionId(id: string): { country: string; name: string } {
  const separator = id.indexOf(':');
  if (separator !== 2) throw new BadRequestError(`Unknown bank "${id}"`);
  return { country: id.slice(0, 2), name: id.slice(3) };
}

export class EnableBankingProvider implements BankProvider {
  readonly id = 'enablebanking' as const;

  constructor(private readonly client: EnableBankingClient) {}

  async institutions(country: string) {
    const aspsps = await this.client.listAspsps(country.toUpperCase());
    return aspsps.map((aspsp) => ({ id: institutionId(aspsp.country, aspsp.name), name: aspsp.name, logo: aspsp.logo }));
  }

  async startLink(input: { institutionId: string; reference: string; redirectUrl: string; now: Date }) {
    const { country, name } = parseInstitutionId(input.institutionId);
    const aspsp = (await this.client.listAspsps(country)).find((candidate) => candidate.name === name);
    if (!aspsp) throw new BadRequestError(`Unknown bank "${name}"`);
    const accessMs = Math.min(aspsp.maximum_consent_validity * 1000, MAX_ACCESS_DAYS * DAY_MS);
    const validUntil = new Date(input.now.getTime() + accessMs).toISOString();
    const authorization = await this.client.startAuthorization({
      aspsp: { name: aspsp.name, country: aspsp.country },
      validUntil,
      redirectUrl: input.redirectUrl,
      state: input.reference,
    });
    return {
      url: authorization.url,
      institutionName: aspsp.name,
      externalId: authorization.authorization_id,
      accessExpiresAt: validUntil,
      // How much history a bank shares varies; most give at least 90 days.
      historyDays: 90,
    };
  }

  async completeLink(input: { institutionName: string; code: string | undefined }) {
    if (!input.code) {
      throw new BadRequestError('The bank did not send an authorisation code back.');
    }
    const session = await this.client.createSession(input.code);
    return {
      externalId: session.session_id,
      accounts: session.accounts.map((account) => ({
        externalId: account.uid,
        name: accountName(input.institutionName, account),
        currency: account.currency,
      })),
    };
  }

  async read(accountId: string, dateFrom: string | undefined): Promise<AccountReading> {
    const transactions = await this.client.getTransactions(accountId, dateFrom);
    const balance = pickBalance(await this.client.getBalances(accountId));
    return { transactions: transactions.filter(isBooked).map(mapTransaction), pending: null, balance };
  }
}
