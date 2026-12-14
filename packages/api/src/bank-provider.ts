import type { BankProviderId, Institution, Minor } from '@budget/core';
import type { ImportedTransaction } from './repository.ts';

export interface StartedLink {
  /** The bank's consent page to send the user to. */
  url: string;
  institutionName: string;
  /** The provider's id for the consent request. */
  externalId: string;
  accessExpiresAt: string;
  historyDays: number;
}

export interface LinkedBankAccount {
  externalId: string;
  name: string;
  currency: string;
}

/**
 * An open-banking service that can link bank accounts and read their
 * transactions. GoCardless and Enable Banking both implement this.
 */
export interface BankProvider {
  readonly id: BankProviderId;
  institutions(country: string): Promise<Institution[]>;
  startLink(input: { institutionId: string; reference: string; redirectUrl: string; now: Date }): Promise<StartedLink>;
  /** Finishes linking once the user is back from their bank, returning the accounts they shared. */
  completeLink(input: {
    externalId: string;
    institutionName: string;
    code: string | undefined;
  }): Promise<{ externalId: string; accounts: LinkedBankAccount[] }>;
  /** Booked transactions, optionally only from a date onwards. */
  transactions(accountId: string, dateFrom: string | undefined): Promise<ImportedTransaction[]>;
  /** The account's current booked balance, if the bank reports one. */
  balance(accountId: string): Promise<Minor | null>;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
