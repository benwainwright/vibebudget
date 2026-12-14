import type { ImportedTransaction } from '../repository.ts';
import type { MonzoAccount, MonzoTransaction } from './client.ts';

/** Settled, not declined, and not a zero-value card check. */
export function isBooked(transaction: MonzoTransaction): boolean {
  return !transaction.decline_reason && Boolean(transaction.settled) && transaction.amount !== 0;
}

/** Pending card payments: already taken off Monzo's balance, but not yet settled. */
export function isPending(transaction: MonzoTransaction): boolean {
  return !transaction.decline_reason && !transaction.settled;
}

function payee(transaction: MonzoTransaction): string {
  if (transaction.metadata?.pot_id) return 'Monzo pot';
  if (typeof transaction.merchant === 'object' && transaction.merchant?.name) return transaction.merchant.name;
  return transaction.counterparty?.name || transaction.description;
}

export function mapTransaction(transaction: MonzoTransaction): ImportedTransaction {
  return {
    importId: transaction.id,
    date: transaction.created.slice(0, 10),
    amount: transaction.amount,
    payee: payee(transaction),
    memo: transaction.notes ?? '',
  };
}

export function accountName(account: MonzoAccount): string {
  const name = account.type === 'uk_retail_joint' ? 'Monzo Joint Account' : 'Monzo Current Account';
  return account.account_number ? `${name} ••${account.account_number.slice(-4)}` : name;
}
