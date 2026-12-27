import { monzoClientSchema } from '@budget/core';
import { problemsByField } from '#src/lib/problems-by-field.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifySuccess, notifyError } from '#src/notify/notify.ts';

export function useMonzoClientForm() {
  const queryClient = useQueryClient();
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const save = useMutation({
    mutationFn: () => unwrap(client.me['monzo-client'].$put({ json: { clientId, clientSecret } })),
    onSuccess: async () => {
      setClientId('');
      setClientSecret('');
      notifySuccess('Monzo is ready to link');
      await Promise.all(
        [['me'], ['bank-status']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
    onError: notifyError,
  });
  const { problems, show, isRight } = useProblems(
    problemsByField(monzoClientSchema.safeParse({ clientId, clientSecret })),
  );
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      save.mutate();
    }
  };
  return { clientId, setClientId, clientSecret, setClientSecret, save, problems, show, submit };
}
