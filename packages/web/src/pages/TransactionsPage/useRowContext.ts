import { hasText } from '@budget/core';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { shownColumns } from '#src/components/domain/transactions/TransactionTable/columns.ts';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { useTransactionActions } from '#src/components/domain/transactions/TransactionRow/useTransactionActions.ts';
import { clause, payeeLink } from '#src/lib/search-link.ts';
import type { useColumnChoice } from '#src/components/domain/transactions/TransactionTable/useColumnChoice.ts';
import type { usePicked } from './usePicked.ts';
import type { useTransactionNames } from './useTransactionNames.ts';
import type { useTransactionSearch } from './useTransactionSearch.ts';

interface RowContextInput
  extends
    Pick<ReturnType<typeof usePicked>, 'picked'>,
    Pick<RowContext, 'layout' | 'hasMouse' | 'onDialog' | 'onMenu' | 'onPick'>,
    Pick<ReturnType<typeof useColumnChoice>, 'hidden'> {
  readonly hasBalance: boolean;
  readonly accountId: string | undefined;
  readonly isReady: boolean;
  readonly known: ReturnType<typeof useTransactionNames>;
  readonly accountClause: string;
  readonly list: Pick<ReturnType<typeof useTransactionSearch>, 'queryText' | 'search'>;
}

type Searches = Pick<RowContext, 'onTag' | 'onPayeeTag' | 'onPayee'>;

function searchesFor({ list, accountClause }: Pick<RowContextInput, 'list' | 'accountClause'>): Searches {
  const inAccount = (query: string) => (hasText(accountClause) ? `${accountClause} and ${query}` : query);
  return {
    onTag: (tag) => {
      list.search(inAccount(clause('tag', tag)));
    },
    onPayeeTag: (tag) => {
      list.search(inAccount(clause('payee.tag', tag)));
    },
    onPayee: (payee) => {
      const query = inAccount(clause('payee', payee));
      if (query !== list.queryText.trim()) {
        list.search(query);
      }
    },
  };
}

export function useRowContext({ accountId, isReady, known, list, accountClause, hidden, hasBalance, ...row }: RowContextInput): RowContext {
  const actions = useTransactionActions();
  const navigate = useNavigate();
  const [tagging, onTagPayee] = useState<string | null>(null);
  const { names, ...lists } = known;
  return {
    ...row,
    columns: shownColumns({ layout: row.layout, hidden, hasAccount: isReady && !hasText(accountId), hasBalance }),
    ...lists,
    accountName: names.accounts,
    scheduleName: names.schedules,
    payees: names.payeeTags,
    actions,
    tagging,
    onTagPayee,
    openPayee: (payee) => {
      void navigate(payeeLink(payee));
    },
    ...searchesFor({ list, accountClause }),
  };
}
