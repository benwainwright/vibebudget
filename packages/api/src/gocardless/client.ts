/**
 * A small client for the GoCardless Bank Account Data API (formerly Nordigen).
 * https://developer.gocardless.com/bank-account-data/overview
 */

export const GOCARDLESS_BASE_URL = 'https://bankaccountdata.gocardless.com';

export interface GoCardlessConfig {
  secretId: string;
  secretKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export interface GcInstitution {
  id: string;
  name: string;
  bic?: string;
  transaction_total_days: string | number;
  max_access_valid_for_days?: string | number;
  countries: string[];
  logo: string;
}

export interface GcAgreement {
  id: string;
  max_historical_days: number;
  access_valid_for_days: number;
}

export type GcRequisitionStatus = 'CR' | 'GC' | 'UA' | 'RJ' | 'SA' | 'GA' | 'LN' | 'EX';

export interface GcRequisition {
  id: string;
  status: GcRequisitionStatus;
  link: string;
  reference: string;
  accounts: string[];
}

export interface GcAmount {
  amount: string;
  currency: string;
}

export interface GcTransaction {
  transactionId?: string;
  internalTransactionId?: string;
  bookingDate?: string;
  valueDate?: string;
  bookingDateTime?: string;
  transactionAmount: GcAmount;
  creditorName?: string;
  debtorName?: string;
  remittanceInformationUnstructured?: string;
  remittanceInformationUnstructuredArray?: string[];
  additionalInformation?: string;
}

export interface GcTransactions {
  transactions: { booked: GcTransaction[]; pending?: GcTransaction[] };
}

export interface GcAccountDetails {
  account: {
    currency?: string;
    name?: string;
    displayName?: string;
    product?: string;
    ownerName?: string;
    iban?: string;
    bban?: string;
  };
}

export interface GcBalances {
  balances: { balanceAmount: GcAmount; balanceType: string; referenceDate?: string }[];
}

export class GoCardlessError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(
      status === 429
        ? 'GoCardless rate limit reached for this account. Banks allow only a few syncs per day; try again later.'
        : `GoCardless request failed with status ${status}: ${body}`,
    );
    this.name = 'GoCardlessError';
  }
}

export class GoCardlessClient {
  private readonly baseUrl: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private token: { access: string; expiresAt: number } | null = null;

  constructor(private readonly config: GoCardlessConfig) {
    this.baseUrl = (config.baseUrl ?? GOCARDLESS_BASE_URL).replace(/\/$/, '');
    this.fetch = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.now = config.now ?? Date.now;
  }

  private async send<T>(method: 'GET' | 'POST', path: string, body?: unknown, authenticated = true): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (authenticated) headers.authorization = `Bearer ${await this.accessToken()}`;
    const response = await this.fetch(`${this.baseUrl}/api/v2${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      throw new GoCardlessError(response.status, await response.text());
    }
    return (await response.json()) as T;
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > this.now()) {
      return this.token.access;
    }
    const result = await this.send<{ access: string; access_expires: number }>(
      'POST',
      '/token/new/',
      { secret_id: this.config.secretId, secret_key: this.config.secretKey },
      false,
    );
    // Refresh a minute early so a token never expires mid-request.
    this.token = { access: result.access, expiresAt: this.now() + (result.access_expires - 60) * 1000 };
    return result.access;
  }

  listInstitutions(country: string): Promise<GcInstitution[]> {
    return this.send('GET', `/institutions/?country=${encodeURIComponent(country)}`);
  }

  getInstitution(institutionId: string): Promise<GcInstitution> {
    return this.send('GET', `/institutions/${encodeURIComponent(institutionId)}/`);
  }

  createAgreement(input: {
    institutionId: string;
    maxHistoricalDays: number;
    accessValidForDays: number;
  }): Promise<GcAgreement> {
    return this.send('POST', '/agreements/enduser/', {
      institution_id: input.institutionId,
      max_historical_days: input.maxHistoricalDays,
      access_valid_for_days: input.accessValidForDays,
      access_scope: ['balances', 'details', 'transactions'],
    });
  }

  createRequisition(input: {
    institutionId: string;
    redirect: string;
    reference: string;
    agreementId: string;
  }): Promise<GcRequisition> {
    return this.send('POST', '/requisitions/', {
      institution_id: input.institutionId,
      redirect: input.redirect,
      reference: input.reference,
      agreement: input.agreementId,
      user_language: 'EN',
    });
  }

  getRequisition(requisitionId: string): Promise<GcRequisition> {
    return this.send('GET', `/requisitions/${encodeURIComponent(requisitionId)}/`);
  }

  getAccountDetails(accountId: string): Promise<GcAccountDetails> {
    return this.send('GET', `/accounts/${encodeURIComponent(accountId)}/details/`);
  }

  getBalances(accountId: string): Promise<GcBalances> {
    return this.send('GET', `/accounts/${encodeURIComponent(accountId)}/balances/`);
  }

  getTransactions(accountId: string, dateFrom?: string): Promise<GcTransactions> {
    const query = dateFrom ? `?date_from=${dateFrom}` : '';
    return this.send('GET', `/accounts/${encodeURIComponent(accountId)}/transactions/${query}`);
  }
}
