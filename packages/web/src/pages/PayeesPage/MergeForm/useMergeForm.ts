import { GIVE_A_NAME } from '#src/lib/problem-texts.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { required } from '@budget/core';
import type { PayeeSummary } from '@budget/core';
import { useState, type SubmitEvent } from 'react';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { updateTransactions } from '#src/cache/transaction-lists.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { IMPORTED_DATA } from '#src/queries/imported-data.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { mergedPayees, withMergedPayee, type Merge } from './merged.ts';
import type { MergeFormProperties } from './MergeForm.tsx';

interface MergeRequest extends Merge {
  readonly shouldAddRules: boolean;
}

async function mergePayees({ names, name, shouldAddRules }: MergeRequest) {
  const { renamed, rules } = await unwrap(
    client.payees.merge.$post({ json: { payees: [...names], name, addRules: shouldAddRules } }),
  );
  notifySuccess(
    `Renamed ${String(renamed)} transaction${renamed === 1 ? '' : 's'} to ${name}` +
      (rules.length > 0 ? ' and added a rule' : ''),
  );
}

export function useMergeForm({ payees, onDone }: Omit<MergeFormProperties, 'onCancel'>) {
  const [name, setName] = useState(required(payees[0]).name);
  const [shouldAddRules, setAddRules] = useState(true);
  const merge = useOptimistic({
    mutationFn: mergePayees,
    affects: [...IMPORTED_DATA, ['rules']],
    update: (queryClient, request) => {
      updateList<PayeeSummary>({
        queryClient,
        queryKey: ['payees'],
        change: (list) => mergedPayees(list, request),
      });
      updateTransactions(queryClient, (transaction) => withMergedPayee(transaction, request));
    },
  });
  const { problems, show, isRight } = useProblems({
    name: name.trim() === '' ? GIVE_A_NAME : undefined,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    merge.mutate({ names: payees.map((payee) => payee.name), name: name.trim(), shouldAddRules });
    onDone();
  };
  return { name, setName, shouldAddRules, setAddRules, problems, show, submit };
}
