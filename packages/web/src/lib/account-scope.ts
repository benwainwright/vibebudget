import { isSameText, requirePresent, buildSearchedAccounts, type Account } from '@budget/core';
import { getClause } from './search-link.ts';

export interface AccountScope {
  readonly isNamed: boolean;
  readonly account: Account | undefined;
  readonly isKnown: boolean;
  readonly isWhole: boolean;
  readonly clause: string;
}

function findOnlyAccountCalled(name: string, accounts: readonly Account[]): Account | undefined {
  const called = accounts.filter((account) => isSameText(account.name, name));
  const open = called.filter((account) => !account.closed);
  const likely = open.length > 0 ? open : called;
  return likely.length === 1 ? likely[0] : undefined;
}

export function buildAccountScope(queryText: string, accounts: readonly Account[] | undefined): AccountScope {
  const { isNamed, names, isNothingElse } = buildSearchedAccounts(queryText);
  const account = names.length === 1 ? findOnlyAccountCalled(requirePresent(names[0]), accounts ?? []) : undefined;
  return {
    isNamed,
    account,
    isKnown: names.length === 0 || accounts !== undefined,
    isWhole: isNothingElse && (names.length === 0 || account !== undefined),
    clause: isNamed ? getClause('account', account?.name ?? 'all') : '',
  };
}
