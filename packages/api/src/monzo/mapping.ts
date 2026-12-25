import { toIsoDate, hasText } from '@budget/core';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import type { MonzoAccount, MonzoTransaction } from './types.ts';

export function isBooked(transaction: MonzoTransaction): boolean {
  return !hasText(transaction.decline_reason) && Boolean(transaction.settled) && transaction.amount !== 0;
}

export function isStuckPending(transaction: MonzoTransaction, before: number): boolean {
  return isPending(transaction) && transaction.amount !== 0 && Date.parse(transaction.created) < before;
}

export function isPending(transaction: MonzoTransaction): boolean {
  return !hasText(transaction.decline_reason) && !hasText(transaction.settled);
}

export function isPotTransfer(transaction: MonzoTransaction): boolean {
  const potId = transaction.metadata?.['pot_id'];
  return Boolean(potId) && (transaction.scheme === 'uk_retail_pot' || transaction.description === potId);
}

export function isCardPayment(transaction: MonzoTransaction): boolean {
  return transaction.scheme === 'mastercard';
}

export const POT_TRANSFER_PAYEE = 'Monzo pot';

function payee(transaction: MonzoTransaction): string {
  const { merchant, counterparty, description } = transaction;
  const merchantName = typeof merchant === 'object' ? merchant?.name : undefined;
  return [merchantName, counterparty?.name].find((name) => hasText(name)) ?? description;
}

export function mapTransaction(transaction: MonzoTransaction): ImportedTransaction {
  return {
    importId: transaction.id,
    date: toIsoDate(new Date(transaction.created)),
    amount: transaction.amount,
    payee: payee(transaction),
    memo: transaction.notes ?? '',
    ...(hasText(transaction.metadata?.['pot_id']) && { potId: transaction.metadata['pot_id'] }),
    ...(isPotTransfer(transaction) && { potTransfer: true }),
    ...(isPotTransfer(transaction) &&
      hasText(transaction.metadata?.['pot_account_id']) && { potAccountId: transaction.metadata['pot_account_id'] }),
  };
}

const SHOWN_DIGITS = 4;

export function accountName(account: MonzoAccount): string {
  const name = account.type === 'uk_retail_joint' ? 'Monzo Joint Account' : 'Monzo Current Account';
  return hasText(account.account_number) ? `${name} ••${account.account_number.slice(-SHOWN_DIGITS)}` : name;
}
