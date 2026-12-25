import { sum, type Minor } from '../money.ts';
import type { Account } from '../types.ts';

/** What the budget's open accounts hold between them, which a forecast starts from. */
export function onHand(accounts: readonly Account[]): Minor {
  return sum(accounts.filter((account) => account.onBudget && !account.closed).map((account) => account.balance));
}
