import type { Account } from '@budget/core';
import { useLocation } from 'react-router';
import { accountScope } from '#src/lib/account-scope.ts';
import { potPath } from '#src/lib/pot-path.ts';
import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';
import { useAccounts } from '#src/queries/use-queries.ts';

const TRANSACTIONS = '/transactions';

const placeOf = (account: Account | undefined) => (account?.pot ? potPath(account.pot) : TRANSACTIONS);

interface Address {
  readonly pathname: string;
  readonly parameters: URLSearchParams;
  readonly accounts: readonly Account[];
}

const potAt = (pathname: string, accounts: readonly Account[]) =>
  accounts.find(({ pot }) => pot !== null && potPath(pot) === pathname)?.id ?? null;

const accountAt = ({ pathname, parameters, accounts }: Address) =>
  pathname === TRANSACTIONS ? parameters.get('accountId') : potAt(pathname, accounts);

const isList = (pathname: string) => pathname === TRANSACTIONS || pathname.startsWith('/pots/');

export function useShownPlace() {
  const { pathname, search } = useLocation();
  const { data: accounts = [] } = useAccounts();
  const parameters = new URLSearchParams(search);
  const { isNamed, account } = accountScope(parameters.get(SEARCH_PARAMETER) ?? '', accounts);
  return isNamed && isList(pathname)
    ? { pathname, path: placeOf(account), shownAccount: account?.id ?? null }
    : { pathname, path: pathname, shownAccount: accountAt({ pathname, parameters, accounts }) };
}
