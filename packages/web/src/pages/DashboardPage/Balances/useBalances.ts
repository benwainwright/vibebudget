import type { Account } from '@budget/core';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { useAccounts, usePotList } from '#src/queries/use-queries.ts';

export interface AccountSection {
  readonly title: string;
  readonly accounts: Account[];
}

export function useBalances() {
  const loaded = useAccounts();
  const { data } = loaded;
  const hiddenPots = new Set(usePotList().data?.hiddenPotIds);
  const open = (data ?? []).filter((account) => !account.closed && !account.hidden && !hiddenPots.has(account.pot?.potId ?? ''));
  const sections: AccountSection[] = [
    { title: 'On budget', accounts: open.filter((account) => account.onBudget) },
    { title: 'Tracking', accounts: open.filter((account) => !account.onBudget) },
  ].filter((section) => section.accounts.length > 0);
  return { error: findLoadError(loaded), isLoading: !data, sections };
}
