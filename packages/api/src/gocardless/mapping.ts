import { createHash } from 'node:crypto';
import { parseMoney, type Minor } from '@budget/core';
import type { ImportedTransaction } from '../repository.ts';
import type { GcAccountDetails, GcBalances, GcTransaction } from './client.ts';

function description(transaction: GcTransaction): string {
  return (
    transaction.remittanceInformationUnstructured ??
    transaction.remittanceInformationUnstructuredArray?.join(' ') ??
    transaction.additionalInformation ??
    ''
  ).trim();
}

/** Converts a booked GoCardless transaction into one we can import. */
export function mapTransaction(transaction: GcTransaction): ImportedTransaction {
  const amount = parseMoney(transaction.transactionAmount.amount);
  const date = (transaction.bookingDate ?? transaction.valueDate ?? transaction.bookingDateTime ?? '').slice(0, 10);
  if (!date) {
    throw new Error('GoCardless transaction has no date');
  }
  const memo = description(transaction);
  const counterparty = amount < 0 ? transaction.creditorName : transaction.debtorName;
  const payee = (counterparty ?? '').trim() || memo || 'Unknown';
  const importId =
    transaction.transactionId ??
    transaction.internalTransactionId ??
    // Some banks provide no stable id, so derive one from the content.
    `hash:${createHash('sha256').update(`${date}|${amount}|${payee}|${memo}`).digest('hex').slice(0, 32)}`;
  return { importId, date, amount, payee, memo: memo === payee ? '' : memo };
}

const BALANCE_PREFERENCE = ['interimBooked', 'closingBooked', 'expected', 'interimAvailable', 'openingBooked'];

/** Picks the most trustworthy booked balance a bank reports. */
export function pickBalance(balances: GcBalances): Minor | null {
  const ranked = [...balances.balances].sort(
    (a, b) => rank(a.balanceType) - rank(b.balanceType),
  );
  const best = ranked[0];
  return best ? parseMoney(best.balanceAmount.amount) : null;
}

function rank(type: string): number {
  const index = BALANCE_PREFERENCE.indexOf(type);
  return index === -1 ? BALANCE_PREFERENCE.length : index;
}

export function accountName(institutionName: string, details: GcAccountDetails): string {
  const { account } = details;
  const label = account.displayName ?? account.name ?? account.product ?? account.ownerName ?? 'Account';
  const number = account.iban ?? account.bban;
  const suffix = number ? ` ••${number.slice(-4)}` : '';
  return `${institutionName} ${label}${suffix}`;
}
