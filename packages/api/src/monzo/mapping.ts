import { toIsoDate, hasText, findValueIfKnown } from '@budget/core';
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

export function isPotMove(transaction: MonzoTransaction): boolean {
  return transaction.scheme === 'uk_retail_pot' || isPotTransfer(transaction);
}

export function isCardPayment(transaction: MonzoTransaction): boolean {
  return transaction.scheme === 'mastercard';
}

export const POT_TRANSFER_PAYEE = 'Monzo pot';

function getPayee(transaction: MonzoTransaction): string {
  const { merchant, counterparty, description } = transaction;
  const merchantName = typeof merchant === 'object' ? merchant?.name : undefined;
  return [merchantName, counterparty?.name].find((name) => hasText(name)) ?? description;
}

const readText = (transaction: MonzoTransaction, key: string): string | null => {
  const value = findValueIfKnown(transaction.metadata ?? {}, key);
  return typeof value === 'string' && value !== '' ? value : null;
};

export function toTransaction(transaction: MonzoTransaction): ImportedTransaction {
  const potId = readText(transaction, 'pot_id');
  const potAccountId = readText(transaction, 'pot_account_id');
  return {
    importId: transaction.id,
    date: toIsoDate(new Date(transaction.created)),
    amount: transaction.amount,
    payee: getPayee(transaction),
    memo: transaction.notes ?? '',
    ...(potId !== null && { potId }),
    ...(isPotTransfer(transaction) && { potTransfer: true }),
    ...(isPotTransfer(transaction) && potAccountId !== null && { potAccountId }),
  };
}

export const toBookedTransaction = (transaction: MonzoTransaction): ImportedTransaction => ({
  ...toTransaction(transaction),
  ...(isPending(transaction) && { unsettled: true }),
});

const SHOWN_DIGITS = 4;

export function getAccountName(account: MonzoAccount): string {
  const name = account.type === 'uk_retail_joint' ? 'Monzo Joint Account' : 'Monzo Current Account';
  return hasText(account.account_number) ? `${name} ••${account.account_number.slice(-SHOWN_DIGITS)}` : name;
}
