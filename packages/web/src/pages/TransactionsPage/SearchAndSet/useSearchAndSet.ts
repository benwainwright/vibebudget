import { required } from '@budget/core';
import { useState } from 'react';
import { idsOf } from '#src/lib/ids-of.ts';
import { useBulkEdit } from '#src/pages/TransactionsPage/BulkActions/useBulkEdit.ts';
import { useCategories } from '#src/queries/use-queries.ts';
import { readChanges } from './read-changes.ts';
import { useProposal, type Shown } from './useProposal.ts';

const NOT_LOADED = { ok: false, message: 'Your accounts and categories haven’t loaded yet. Try again in a moment.' } as const;

export function useSearchAndSet(shown: Shown) {
  const { data: { categories } = {} } = useCategories();
  const [unread, setUnread] = useState<string>();
  const { find, forget, problem, ...proposed } = useProposal(shown);
  const save = useBulkEdit();
  const startAgain = () => {
    setUnread(undefined);
    forget();
  };
  const review = (text: string) => {
    const { data: accounts } = shown.accounts;
    startAgain();
    const read = accounts && categories ? readChanges({ text, accounts, categories }) : NOT_LOADED;
    if (read.ok) {
      find(read.wanted);
    } else {
      setUnread(read.message);
    }
  };
  const run = () => {
    const { matches, changes } = required(proposed.proposal);
    save.mutate({ ids: idsOf(matches), ...changes });
  };
  return { ...proposed, problem: unread ?? problem, startAgain, review, run };
}
