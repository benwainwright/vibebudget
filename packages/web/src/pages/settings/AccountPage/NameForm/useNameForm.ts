import { updateMeSchema } from '@budget/core';
import { problemsByField } from '#src/lib/problems-by-field.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifySuccess, notifyError } from '#src/notify/notify.ts';
import { type NameFormProperties } from './NameForm.tsx';

export function useNameForm({ me }: NameFormProperties) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(me.name);
  const save = useMutation({
    mutationFn: () => unwrap(client.me.$patch({ json: { name } })),
    onSuccess: async (saved) => {
      setName(saved.name);
      notifySuccess(`You sign in as ${saved.name} now`);
      await Promise.all(
        [['me'], ['users']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
    onError: notifyError,
  });
  const { problems, show, isRight } = useProblems(
    problemsByField(updateMeSchema.safeParse({ name })),
  );
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      save.mutate();
    }
  };
  return { name, setName, save, problems, show, submit };
}
