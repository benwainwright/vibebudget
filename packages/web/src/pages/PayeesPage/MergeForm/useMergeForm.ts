import { useState, type SubmitEvent } from 'react';
import { type PayeeSummary } from '@budget/core';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../notify/notify.ts';
import { IMPORTED_DATA } from '../../../queries/imported-data.ts';
import { type MergeFormProperties } from './MergeForm.tsx';

export function useMergeForm({ payees, onDone }: MergeFormProperties) {
  const [name, setName] = useState((payees[0] as PayeeSummary).name);
  const [shouldAddRules, setAddRules] = useState(true);
  const queryClient = useQueryClient();
  const merge = useMutation({
    mutationFn: () =>
      unwrap(client.payees.merge.$post({ json: { payees: payees.map((payee) => payee.name), name, addRules: shouldAddRules } })),
    onSuccess: ({ renamed, rules }) => {
      notifySuccess(
        `Renamed ${String(renamed)} transaction${renamed === 1 ? '' : 's'} to ${name.trim()}` +
          (rules.length > 0 ? ' and added a rule' : ''),
      );
      onDone();
    },
    onError: notifyError,
    onSettled: () => Promise.all([...IMPORTED_DATA, ['rules']].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    merge.mutate();
  };
  return { name, setName, shouldAddRules, setAddRules, merge, submit };
}
