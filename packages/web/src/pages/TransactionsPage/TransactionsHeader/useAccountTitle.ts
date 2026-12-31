import { useEffect } from 'react';
import { hasText } from '@budget/core';
import { findFirstMainAccount } from '#src/pages/TransactionsPage/first-main-account.ts';
import type { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';

const EVERYTHING = 'All transactions';
const NOT_KNOWN_YET = '\u{A0}';
const FIRST_ACCOUNT = 'first';

const getTitleKey = (accountId: string) => `budget.last.account-title.${accountId}`;

const describeLastTitle = (accountId = FIRST_ACCOUNT) => localStorage.getItem(getTitleKey(accountId)) ?? NOT_KNOWN_YET;

type ShownAccount = ReturnType<typeof useShownAccount>;

export function useAccountTitle({ accounts, accountId, account, isReady, scope }: ShownAccount): string {
  const first = findFirstMainAccount(accounts.data)?.name;
  useEffect(() => {
    if (hasText(first)) {
      localStorage.setItem(getTitleKey(FIRST_ACCOUNT), first);
    }
  }, [first]);
  useEffect(() => {
    if (account) {
      localStorage.setItem(getTitleKey(account.id), account.name);
    }
  }, [account]);
  if (account) {
    return account.name;
  }
  const isEverything = !accounts.isPending || (isReady && !hasText(accountId));
  if (isEverything) {
    return EVERYTHING;
  }
  return scope.isNamed ? NOT_KNOWN_YET : describeLastTitle(accountId);
}
