import { toIsoDate } from '@budget/core';
import type { ImportedTransaction } from '../repository/index.ts';
import type { MonzoAccount, MonzoTransaction } from './client.ts';

/** Settled, not declined, and not a zero-value card check. */
export function isBooked(transaction: MonzoTransaction): boolean {
  return !transaction.decline_reason && Boolean(transaction.settled) && transaction.amount !== 0;
}

/**
 * A payment that never settled but has been pending longer than card payments
 * take: Monzo still counts it, and lists it as done in its own app and exports,
 * though its API never gives it a settled date. Some merchants that take a hold
 * first, such as Uber and Amazon, leave payments like this.
 */
export function isStuckPending(transaction: MonzoTransaction, before: number): boolean {
  return isPending(transaction) && transaction.amount !== 0 && Date.parse(transaction.created) < before;
}

/** Pending card payments: already taken off Monzo's balance, but not yet settled. */
export function isPending(transaction: MonzoTransaction): boolean {
  return !transaction.decline_reason && !transaction.settled;
}

/**
 * Money moving between the account and one of its pots. Each pot is an account
 * of its own in the app, so these come in as transfers. A bill paid from a pot
 * also names the pot, but it's spending. Monzo names the pot as the description
 * of a move.
 */
export function isPotTransfer(transaction: MonzoTransaction): boolean {
  const potId = transaction.metadata?.pot_id;
  return Boolean(potId) && (transaction.scheme === 'uk_retail_pot' || transaction.description === potId);
}

/** Paid by card, or refunded to one. */
export function isCardPayment(transaction: MonzoTransaction): boolean {
  return transaction.scheme === 'mastercard';
}

/** The payee earlier versions gave pot transfers, when they were still imported. */
export const POT_TRANSFER_PAYEE = 'Monzo pot';

function payee(transaction: MonzoTransaction): string {
  if (typeof transaction.merchant === 'object' && transaction.merchant?.name) return transaction.merchant.name;
  return transaction.counterparty?.name || transaction.description;
}

export function mapTransaction(transaction: MonzoTransaction): ImportedTransaction {
  return {
    importId: transaction.id,
    // The day it was here: Monzo gives times in UTC, an hour behind in summer.
    date: toIsoDate(new Date(transaction.created)),
    amount: transaction.amount,
    payee: payee(transaction),
    memo: transaction.notes ?? '',
    ...(transaction.metadata?.pot_id ? { potId: transaction.metadata.pot_id } : {}),
    ...(isPotTransfer(transaction) ? { potTransfer: true } : {}),
    ...(isPotTransfer(transaction) && transaction.metadata?.pot_account_id ? { potAccountId: transaction.metadata.pot_account_id } : {}),
  };
}

/** How much of an account number is shown, to tell accounts apart. */
const SHOWN_DIGITS = 4;

export function accountName(account: MonzoAccount): string {
  const name = account.type === 'uk_retail_joint' ? 'Monzo Joint Account' : 'Monzo Current Account';
  return account.account_number ? `${name} ••${account.account_number.slice(-SHOWN_DIGITS)}` : name;
}
