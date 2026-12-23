import type { BankProviderId, Institution, Minor, Pot } from '@budget/core';
import type { ImportedTransaction } from './repository/index.ts';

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
 * transactions. Monzo, Enable Banking and GoCardless implement this.
 *
 * Providers throw ApprovalPendingError from completeLink while the user still
 * has to approve access in their banking app, and ReconnectRequiredError when
 * access has lapsed.
 */
/** What making sure of a webhook found at the bank and changed. */
export interface WebhookChanges {
  /** The addresses the bank was sending to before. */
  found: string[];
  /** Old addresses of this app's that were taken off. */
  removed: string[];
  /** Whether the address had to be added. */
  added: boolean;
}

/** Payments made straight from a pot, such as with a card of its own. */
export interface PotPayments {
  settled: ImportedTransaction[];
  pending: ImportedTransaction[];
}

/** What a bank says about an account. */
export interface AccountReading {
  /** Booked transactions. */
  transactions: ImportedTransaction[];
  /** Card payments not settled yet; null for a bank that doesn't share them. */
  pending: ImportedTransaction[] | null;
  /** The booked balance, if the bank reports one. */
  balance: Minor | null;
}

export interface BankProvider {
  readonly id: BankProviderId;
  institutions(country: string): Promise<Institution[]>;
  startLink(input: { institutionId: string; reference: string; redirectUrl: string; now: Date }): Promise<StartedLink>;
  /** Finishes linking once the user is back from their bank, returning the accounts they shared. */
  completeLink(input: {
    /** Our reference for the link. */
    reference: string;
    externalId: string;
    institutionName: string;
    code: string | undefined;
  }): Promise<{ externalId: string; accounts: LinkedBankAccount[] }>;
  /**
   * The account's balance and its transactions, optionally only from a date
   * onwards, which has to be early enough to list every payment still
   * pending. `linkId` is our reference for the link the account came from.
   */
  read(accountId: string, dateFrom: string | undefined, linkId: string): Promise<AccountReading>;
  /**
   * Whether payments are listed as they're made (Monzo), so a sync need only
   * look back a few days. Other banks can list one days after its date.
   */
  readonly listsAtOnce?: boolean;
  /**
   * A payee that earlier versions imported but are now left out, such as Monzo
   * pot transfers. They are removed on the next sync.
   */
  readonly retiredPayee?: string;
  /** Savings pots, for banks that have them (Monzo). */
  pots?(accountId: string, linkId: string): Promise<Pot[]>;
  /** What can be spent from the account now, outside its pots (banks with pots). */
  mainBalance?(accountId: string, linkId: string): Promise<Minor>;
  /**
   * Every pot the account has had, deleted ones too (banks with pots). Each is
   * kept as an account of its own, and moves to and from it come in as transfers.
   */
  allPots?(accountId: string, linkId: string): Promise<(Pot & { deleted: boolean })[]>;
  /**
   * Payments made straight from a pot since a time, for banks that leave them
   * out of `transactions`. `potAccountId` is the account the bank keeps them
   * in. Null when the bank won't share them.
   */
  potPayments?(pot: { id: string; potAccountId: string }, since: string, linkId: string): Promise<PotPayments | null>;
  /** Makes sure the bank tells `url` about new transactions as they happen (Monzo). */
  ensureWebhook?(accountId: string, linkId: string, url: string): Promise<WebhookChanges>;
  /** Access that works now, for the quick sync to ask the bank about an account directly (banks with pots). */
  accessToken?(accountId: string, linkId: string): Promise<string>;
  /** Moves money into a pot (a positive amount) or out of it (negative). */
  movePot?(accountId: string, linkId: string, potId: string, amount: Minor, dedupeId: string): Promise<void>;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
