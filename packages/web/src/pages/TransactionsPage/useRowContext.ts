import { hasText } from '@budget/core';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';
import { useTransactionActions } from '#src/components/TransactionRow/useTransactionActions.ts';
import { clause } from '#src/lib/search-link.ts';
import type { usePicked } from './usePicked.ts';
import type { useTransactionNames } from './useTransactionNames.ts';
import type { useTransactionSearch } from './useTransactionSearch.ts';

interface RowContextInput extends Pick<ReturnType<typeof usePicked>, 'picked' | 'pick'>, Pick<RowContext, 'onDialog' | 'showBalance'> {
  readonly accountId: string | undefined;
  readonly isReady: boolean;
  readonly known: ReturnType<typeof useTransactionNames>;
  readonly list: Pick<ReturnType<typeof useTransactionSearch>, 'queryText' | 'search'>;
}

export function useRowContext({ accountId, isReady, known, list, picked, pick, showBalance, onDialog }: RowContextInput): RowContext {
  const actions = useTransactionActions();
  const { names, ...lists } = known;
  return {
    showAccount: isReady && !hasText(accountId),
    showBalance,
    ...lists,
    accountName: names.accounts,
    scheduleName: names.schedules,
    payees: names.payeeTags,
    actions,
    picked,
    onDialog,
    onTag: (tag) => {
      list.search(clause('tag', tag));
    },
    onPayee: (payee) => {
      const query = clause('payee', payee);
      if (query !== list.queryText.trim()) {
        list.search(query);
      }
    },
    onPick: (id, isOn) => {
      pick([id], isOn);
    },
  };
}
