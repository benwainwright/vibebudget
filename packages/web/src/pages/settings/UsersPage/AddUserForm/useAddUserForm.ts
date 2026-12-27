import { newUserSchema } from '@budget/core';
import { problemsByField } from '#src/lib/problems-by-field.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifySuccess, notifyError } from '#src/notify/notify.ts';
import { queries } from '#src/queries/queries.ts';
import { type AddUserFormProperties } from './AddUserForm.tsx';

export function useAddUserForm({ onDone }: AddUserFormProperties) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const add = useMutation({
    mutationFn: () => unwrap(client.users.$post({ json: { name, password } })),
    onSuccess: async (user) => {
      notifySuccess(`${user.name} can sign in now`);
      onDone();
      await queryClient.invalidateQueries({ queryKey: queries.users().queryKey });
    },
    onError: notifyError,
  });
  const { problems, show, isRight } = useProblems(problemsByField(newUserSchema.safeParse({ name, password })));
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      add.mutate();
    }
  };
  return { name, setName, password, setPassword, add, problems, show, submit };
}
