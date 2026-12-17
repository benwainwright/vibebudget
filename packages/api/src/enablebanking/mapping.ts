import { createHash } from 'node:crypto';
import { parseMoney, type Minor } from '@budget/core';
import type { ImportedTransaction } from '../repository/index.ts';
import type { EbAccount, EbBalances, EbTransaction } from './client.ts';

/** True for transactions the bank has booked (not pending, rejected or cancelled). */
export function isBooked(transaction: EbTransaction): boolean {
  return transaction.status === 'BOOK';
}

/**
 * Converts an Enable Banking transaction into one we can import. Amounts come
 * unsigned, with credit_debit_indicator saying which way the money moved.
 */
export function mapTransaction(transaction: EbTransaction): ImportedTransaction {
  const magnitude = Math.abs(parseMoney(transaction.transaction_amount.amount));
  const amount = transaction.credit_debit_indicator === 'DBIT' ? -magnitude : magnitude;
  const date = (transaction.booking_date ?? transaction.value_date ?? transaction.transaction_date ?? '').slice(0, 10);
  if (!date) {
    throw new Error('Enable Banking transaction has no date');
  }
  const memo = (transaction.remittance_information?.join(' ') ?? transaction.note ?? '').trim();
  const counterparty = amount < 0 ? transaction.creditor?.name : transaction.debtor?.name;
  const payee = (counterparty ?? '').trim() || memo || 'Unknown';
  const importId =
    transaction.entry_reference ??
    transaction.transaction_id ??
    // Some banks provide no stable id, so derive one from the content.
    `hash:${createHash('sha256').update(`${date}|${amount}|${payee}|${memo}`).digest('hex').slice(0, 32)}`;
  return { importId, date, amount, payee, memo: memo === payee ? '' : memo };
}

/** ISO 20022 balance types, most trustworthy first: interim booked, closing booked, expected, interim available. */
const BALANCE_PREFERENCE = ['ITBD', 'CLBD', 'XPCD', 'ITAV', 'OPBD', 'CLAV'];

export function pickBalance(result: EbBalances): Minor | null {
  const rank = (type: string) => {
    const index = BALANCE_PREFERENCE.indexOf(type);
    return index === -1 ? BALANCE_PREFERENCE.length : index;
  };
  const best = [...result.balances].sort((a, b) => rank(a.balance_type) - rank(b.balance_type))[0];
  return best ? parseMoney(best.balance_amount.amount) : null;
}

export function accountName(institutionName: string, account: EbAccount): string {
  const label = account.name ?? account.product ?? account.details ?? 'Account';
  const number = account.account_id?.iban ?? account.account_id?.other?.identification;
  const suffix = number ? ` ••${number.slice(-4)}` : '';
  return `${institutionName} ${label}${suffix}`;
}
