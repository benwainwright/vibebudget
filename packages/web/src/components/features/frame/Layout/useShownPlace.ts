import type { Account } from '@budget/core';
import { useLocation } from 'react-router';
import { buildAccountScope } from '#src/lib/account-scope.ts';
import { getPotPath } from '#src/lib/pot-path.ts';
import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';
import { useAccounts } from '#src/queries/use-queries.ts';

const TRANSACTIONS = '/transactions';

const getPlaceOf = (account: Account | undefined) => (account?.pot ? getPotPath(account.pot) : TRANSACTIONS);

interface Address {
  readonly pathname: string;
  readonly parameters: URLSearchParams;
  readonly accounts: readonly Account[];
}

const findPotAt = (pathname: string, accounts: readonly Account[]) =>
  accounts.find(({ pot }) => pot !== null && getPotPath(pot) === pathname)?.id ?? null;

const findAccountAt = ({ pathname, parameters, accounts }: Address) =>
  pathname === TRANSACTIONS ? parameters.get('accountId') : findPotAt(pathname, accounts);

const isList = (pathname: string) => pathname === TRANSACTIONS || pathname.startsWith('/pots/');

export function useShownPlace() {
  const { pathname, search } = useLocation();
  const { data: accounts = [] } = useAccounts();
  const parameters = new URLSearchParams(search);
  const { isNamed, account } = buildAccountScope(parameters.get(SEARCH_PARAMETER) ?? '', accounts);
  return isNamed && isList(pathname)
    ? { pathname, path: getPlaceOf(account), shownAccount: account?.id ?? null }
    : { pathname, path: pathname, shownAccount: findAccountAt({ pathname, parameters, accounts }) };
}
