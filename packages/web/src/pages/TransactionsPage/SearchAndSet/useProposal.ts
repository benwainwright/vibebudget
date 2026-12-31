import { MAX_BULK_TRANSACTIONS } from '@budget/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { buildAccountScope } from '#src/lib/account-scope.ts';
import { notifyError } from '#src/notify/notify.ts';
import type { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';
import type { Proposal } from './describe-changes.ts';
import { findMatches } from './find-matches.ts';
import type { WantedChanges } from './read-changes.ts';

export type Shown = Pick<ReturnType<typeof useShownAccount>, 'accounts' | 'accountId' | 'account'>;

const NO_MATCHES = 'No transactions match, so there’s nothing to change';
const TOO_MANY = `That matches over ${String(MAX_BULK_TRANSACTIONS)} transactions, the most that can change at once. Narrow it down.`;

function buildPlaceOf(where: string, { accounts, accountId, account }: Shown) {
  const scope = buildAccountScope(where, accounts.data);
  return scope.isNamed
    ? { accountId: scope.account?.id, account: scope.account?.name, shownOnly: undefined }
    : { accountId, account: account?.name ?? 'all accounts', shownOnly: account?.name };
}

function findProblemWith(count: number): string | undefined {
  if (count === 0) {
    return NO_MATCHES;
  }
  return count > MAX_BULK_TRANSACTIONS ? TOO_MANY : undefined;
}

async function propose(wanted: WantedChanges, shown: Shown): Promise<Proposal> {
  const { accountId, ...place } = buildPlaceOf(wanted.where, shown);
  return { ...wanted, ...place, matches: await findMatches({ query: wanted.where, accountId }) };
}

export function useProposal(shown: Shown) {
  const [isAsking, setIsAsking] = useState(false);
  const find = useMutation({ mutationFn: (wanted: WantedChanges) => propose(wanted, shown), onError: notifyError });
  const problem = find.data && findProblemWith(find.data.matches.length);
  return {
    proposal: find.data,
    problem,
    isAsking: isAsking && find.data !== undefined && problem === undefined,
    isFinding: find.isPending,
    find: (wanted: WantedChanges) => {
      setIsAsking(true);
      find.mutate(wanted);
    },
    dismiss: () => {
      setIsAsking(false);
    },
    forget: find.reset,
  };
}
