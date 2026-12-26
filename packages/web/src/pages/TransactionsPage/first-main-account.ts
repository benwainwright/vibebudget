import type { Account } from '@budget/core';

export const firstMainAccount = (accounts: readonly Account[] = []): Account | undefined =>
  accounts.find(({ closed, hidden, pot }) => !closed && !hidden && !pot);
