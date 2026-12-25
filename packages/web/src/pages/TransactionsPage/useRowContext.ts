import type { RowContext } from '../../components/TransactionRow/row-context.ts';
import { useTransactionActions } from '../../components/TransactionRow/useTransactionActions.ts';
import { clause } from '../../lib/search-link.ts';
import type { usePicked } from './usePicked.ts';
import type { useTransactionNames } from './useTransactionNames.ts';
import type { useTransactionSearch } from './useTransactionSearch.ts';

interface RowContextInput extends Pick<ReturnType<typeof usePicked>, 'picked' | 'pick'>, Pick<RowContext, 'onDialog' | 'showBalance'> {
  readonly accountId: string | undefined;
  readonly known: ReturnType<typeof useTransactionNames>;
  readonly list: Pick<ReturnType<typeof useTransactionSearch>, 'queryText' | 'search'>;
}

export function useRowContext({ accountId, known, list, picked, pick, showBalance, onDialog }: RowContextInput): RowContext {
  const actions = useTransactionActions();
  const { names, ...lists } = known;
  return {
    showAccount: !accountId,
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
