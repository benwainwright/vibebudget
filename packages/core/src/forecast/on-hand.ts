import { sum, type Minor } from '#src/money.ts';
import { isCashSetAside, type Account } from '#src/types.ts';

const isOnHand = (account: Account): boolean => account.onBudget && !account.closed && !isCashSetAside(account);

export function onHand(accounts: readonly Account[]): Minor {
  return sum(accounts.filter((account) => isOnHand(account)).map((account) => account.balance));
}
