import { sum, type Minor } from '#src/money.ts';
import type { Account } from '#src/types.ts';

export function onHand(accounts: readonly Account[]): Minor {
  return sum(
    accounts
      .filter((account) => account.onBudget && !account.closed)
      .map((account) => account.balance),
  );
}
