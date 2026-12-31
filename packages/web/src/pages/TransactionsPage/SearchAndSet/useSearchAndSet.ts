import { requirePresent } from '@budget/core';
import { useState } from 'react';
import { listIdsOf } from '#src/lib/ids-of.ts';
import { announceRuleAdded } from '#src/components/domain/transactions/TransactionDialog/say-added.ts';
import { useSaveRule } from '#src/components/domain/rules/RuleForm/useSaveRule.ts';
import { useBulkEdit } from '#src/pages/TransactionsPage/BulkActions/useBulkEdit.ts';
import { useCategories } from '#src/queries/use-queries.ts';
import type { Proposal } from './describe-changes.ts';
import { readChanges } from './read-changes.ts';
import { toRule } from './rule-from.ts';
import { useProposal, type Shown } from './useProposal.ts';

const NOT_LOADED = { ok: false, message: 'Your accounts and categories haven’t loaded yet. Try again in a moment.' } as const;

function useRun() {
  const save = useBulkEdit();
  const rule = useSaveRule(null);
  return (proposal: Proposal, shouldAddRule: boolean) => {
    save.mutate({ ids: listIdsOf(proposal.matches), ...proposal.changes });
    if (!shouldAddRule) {
      return;
    }

    const fields = toRule(proposal);
    rule.mutate(
      { fields, isApplied: false, isOverwriting: false },
      {
        onSuccess: () => {
          announceRuleAdded(fields.name);
        },
      },
    );
  };
}

export function useSearchAndSet(shown: Shown) {
  const { data: { categories } = {} } = useCategories();
  const [unread, setUnread] = useState<string>();
  const { find, forget, problem, ...proposed } = useProposal(shown);
  const [shouldAddRule, setShouldAddRule] = useState(false);
  const runNow = useRun();
  const startAgain = () => {
    setShouldAddRule(false);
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
    runNow(requirePresent(proposed.proposal), shouldAddRule);
  };
  return { ...proposed, problem: unread ?? problem, startAgain, review, run, shouldAddRule, setAddRule: setShouldAddRule };
}
