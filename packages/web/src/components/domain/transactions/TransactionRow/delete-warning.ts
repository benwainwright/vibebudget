import { hasText, type Transaction, type Account } from '@budget/core';

export function deleteWarning(transaction: Transaction, accounts: Account[] | undefined): string {
  const other = accounts?.find((account) => account.id === transaction.transferAccountId)?.name;
  const parts: string[] = [];
  if (hasText(other)) {
    parts.push(`Its other side in ${other} goes too, or needs a category if it came from the bank.`);
  }
  if (transaction.source === 'bank') {
    parts.push('It came from the bank, and won’t be imported again if you link this account again.');
  }
  return [...parts, 'This can’t be undone.'].join(' ');
}
