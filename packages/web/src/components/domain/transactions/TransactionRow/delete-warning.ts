import { hasText, type Transaction, type Account } from '@budget/core';

export function deleteWarning(transaction: Transaction, accounts: Account[] | undefined): string {
  const name = transaction.payee || 'this transaction';
  const other = accounts?.find((account) => account.id === transaction.transferAccountId)?.name;
  const parts = [`Delete ${name}?`];
  if (hasText(other)) {
    parts.push(
      `Its other side in ${other} goes too, or needs a category if it came from the bank.`,
    );
  }
  if (transaction.source === 'bank') {
    parts.push(
      'It won’t be imported again, so this account’s balance will no longer match the bank’s.',
    );
  }
  return parts.join(' ');
}
