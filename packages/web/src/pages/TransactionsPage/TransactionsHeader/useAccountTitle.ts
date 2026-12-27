import { useEffect } from 'react';
import { hasText } from '@budget/core';
import { firstMainAccount } from '#src/pages/TransactionsPage/first-main-account.ts';
import type { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';

const EVERYTHING = 'All transactions';
const NOT_KNOWN_YET = '\u{A0}';
const FIRST_ACCOUNT = 'first';

const titleKey = (accountId: string) => `budget.last.account-title.${accountId}`;

const lastTitle = (accountId = FIRST_ACCOUNT) => localStorage.getItem(titleKey(accountId)) ?? NOT_KNOWN_YET;

type ShownAccount = ReturnType<typeof useShownAccount>;

export function useAccountTitle({ accounts, accountId, account, isReady, scope }: ShownAccount): string {
  const first = firstMainAccount(accounts.data)?.name;
  useEffect(() => {
    if (hasText(first)) {
      localStorage.setItem(titleKey(FIRST_ACCOUNT), first);
    }
  }, [first]);
  useEffect(() => {
    if (account) {
      localStorage.setItem(titleKey(account.id), account.name);
    }
  }, [account]);
  if (account) {
    return account.name;
  }
  const isEverything = !accounts.isPending || (isReady && !hasText(accountId));
  if (isEverything) {
    return EVERYTHING;
  }
  return scope.isNamed ? NOT_KNOWN_YET : lastTitle(accountId);
}
