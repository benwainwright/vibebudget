import { changePasswordSchema } from '@budget/core';
import { groupProblemsByField } from '#src/lib/problems-by-field.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { useState, type SubmitEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { tokenStore } from '#src/api/token-store.ts';
import { notifySuccess, notifyError } from '#src/notify/notify.ts';

export function usePasswordForm() {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const save = useMutation({
    mutationFn: () => unwrap(client.me.password.$post({ json: { current, password } })),
    onSuccess: ({ token }) => {
      tokenStore.set(token);
      setCurrent('');
      setPassword('');
      notifySuccess('Password changed. Other devices need to sign in again.');
    },
    onError: notifyError,
  });
  const { problems, show, isRight } = useProblems(groupProblemsByField(changePasswordSchema.safeParse({ current, password })));
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      save.mutate();
    }
  };
  return { current, setCurrent, password, setPassword, save, problems, show, submit };
}
