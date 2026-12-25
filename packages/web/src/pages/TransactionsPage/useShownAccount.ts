import { hasText, type Account } from '@budget/core';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';
import { useAccounts } from '#src/queries/use-queries.ts';

const ALL_ACCOUNTS = 'all';
const ACCOUNT_PARAMETER = 'accountId';

const isMain = ({ closed, hidden, pot }: Account) => !closed && !hidden && !pot;

const isNarrowedBy = (parameters: URLSearchParams) => parameters.has(ACCOUNT_PARAMETER) || parameters.has(SEARCH_PARAMETER);

export function useShownAccount(pot: string | undefined) {
  const [parameters, setParameters] = useSearchParams();
  const accounts = useAccounts();
  const isNarrowed = pot !== undefined || isNarrowedBy(parameters);
  const firstAccount = isNarrowed ? undefined : accounts.data?.find((account) => isMain(account))?.id;
  useEffect(() => {
    if (!hasText(firstAccount)) {
      return;
    }
    const next = new URLSearchParams(parameters);
    next.set(ACCOUNT_PARAMETER, firstAccount);
    setParameters(next, { replace: true });
  }, [firstAccount, parameters, setParameters]);
  const chosen = parameters.get(ACCOUNT_PARAMETER) ?? firstAccount;
  const accountId = pot ?? (chosen === ALL_ACCOUNTS ? undefined : chosen);
  const account = accounts.data?.find((candidate) => candidate.id === accountId);
  return { accounts, accountId, account, isReady: isNarrowed || !accounts.isPending };
}
