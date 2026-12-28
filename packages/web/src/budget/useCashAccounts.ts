import { type Account, isCashSetAside } from '@budget/core';
import { useAccounts } from '#src/queries/use-queries.ts';

export function useCashAccounts(): Account[] {
  const { data = [] } = useAccounts();
  return data.filter((account) => isCashSetAside(account) && !account.closed);
}
