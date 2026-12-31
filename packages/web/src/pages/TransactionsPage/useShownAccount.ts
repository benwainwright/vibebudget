import { hasText } from '@budget/core';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { buildAccountScope, type AccountScope } from '#src/lib/account-scope.ts';
import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';
import { findFirstMainAccount } from './first-main-account.ts';
import { useAccounts } from '#src/queries/use-queries.ts';

const ALL_ACCOUNTS = 'all';
const ACCOUNT_PARAMETER = 'accountId';

const isNarrowedBy = (parameters: URLSearchParams) => parameters.has(ACCOUNT_PARAMETER) || parameters.has(SEARCH_PARAMETER);

function useGoToAccount(accountId: string | undefined) {
  const [parameters, setParameters] = useSearchParams();
  useEffect(() => {
    if (!hasText(accountId)) {
      return;
    }
    const next = new URLSearchParams(parameters);
    next.set(ACCOUNT_PARAMETER, accountId);
    setParameters(next, { replace: true });
  }, [accountId, parameters, setParameters]);
}

const findAccountToShow = (scope: AccountScope, current: string | undefined) => (scope.isNamed ? scope.account?.id : current);

const keepUnlessAll = (accountId: string | undefined) => (accountId === ALL_ACCOUNTS ? undefined : accountId);

export function useShownAccount(pot: string | undefined) {
  const [parameters] = useSearchParams();
  const accounts = useAccounts();
  const scope = buildAccountScope(parameters.get(SEARCH_PARAMETER) ?? '', accounts.data);
  const isNarrowed = pot !== undefined || isNarrowedBy(parameters);
  const firstAccount = isNarrowed ? undefined : findFirstMainAccount(accounts.data)?.id;
  useGoToAccount(firstAccount);
  const chosen = parameters.get(ACCOUNT_PARAMETER) ?? firstAccount;
  const accountId = findAccountToShow(scope, pot ?? keepUnlessAll(chosen));
  const account = accounts.data?.find((candidate) => candidate.id === accountId);
  return { accounts, accountId, account, isReady: (isNarrowed && scope.isKnown) || !accounts.isPending, scope };
}
