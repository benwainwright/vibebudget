import type { Account } from '@budget/core';

export function findDefaultAccount(accounts: readonly Account[]): Account | undefined {
  const open = accounts.filter((account) => !account.closed && account.onBudget);
  return open.find((account) => account.bank !== null) ?? open[0];
}
