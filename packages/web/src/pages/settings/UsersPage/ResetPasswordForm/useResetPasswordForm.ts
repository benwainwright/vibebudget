import { useState, type SubmitEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { type ResetPasswordFormProperties } from './ResetPasswordForm.tsx';

export function useResetPasswordForm({ user, onDone }: ResetPasswordFormProperties) {
  const [password, setPassword] = useState('');
  const reset = useMutation({
    mutationFn: () => unwrap(client.users[':id'].password.$post({ param: { id: user.id }, json: { password } })),
    onSuccess: () => {
      notifySuccess(`${user.name} has a new password`);
      onDone();
    },
    onError: notifyError,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    reset.mutate();
  };
  return { password, setPassword, reset, submit };
}
