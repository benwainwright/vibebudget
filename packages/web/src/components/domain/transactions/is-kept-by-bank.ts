import type { Account, Transaction } from '@budget/core';

export function isKeptByBank({ accountId, awaitingBank }: Transaction, accounts: readonly Account[] = []): boolean {
  const isLinked = accounts.some(({ id, bank }) => id === accountId && bank !== null);
  return isLinked && awaitingBank !== true;
}
