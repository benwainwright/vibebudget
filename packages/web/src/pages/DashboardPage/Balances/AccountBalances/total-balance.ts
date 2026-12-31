import type { Account } from '@budget/core';
import { formatMoneyAmount } from '#src/lib/format.ts';

export function findTotalBalance(accounts: readonly Account[]): string | null {
  const currencies = new Set(accounts.map((account) => account.currency));
  if (currencies.size > 1) {
    return null;
  }
  let total = 0;
  for (const account of accounts) {
    total += account.balance;
  }
  return formatMoneyAmount(total, [...currencies][0]);
}
