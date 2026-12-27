import { resetPasswordSchema } from '@budget/core';
import { problemsByField } from '#src/lib/problems-by-field.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { useState, type SubmitEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifySuccess, notifyError } from '#src/notify/notify.ts';
import { type ResetPasswordFormProperties } from './ResetPasswordForm.tsx';

export function useResetPasswordForm({ user, onDone }: ResetPasswordFormProperties) {
  const [password, setPassword] = useState('');
  const reset = useMutation({
    mutationFn: () =>
      unwrap(client.users[':id'].password.$post({ param: { id: user.id }, json: { password } })),
    onSuccess: () => {
      notifySuccess(`${user.name} has a new password`);
      onDone();
    },
    onError: notifyError,
  });
  const { problems, show, isRight } = useProblems(
    problemsByField(resetPasswordSchema.safeParse({ password })),
  );
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      reset.mutate();
    }
  };
  return { password, setPassword, reset, problems, show, submit };
}
