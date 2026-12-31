import type { Account } from '@budget/core';

export const findFirstMainAccount = (accounts: readonly Account[] = []): Account | undefined =>
  accounts.find(({ closed, hidden, pot }) => !closed && !hidden && !pot);
