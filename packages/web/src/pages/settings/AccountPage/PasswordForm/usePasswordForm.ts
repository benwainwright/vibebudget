import { useState, type SubmitEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { tokenStore } from '../../../../api/token-store.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';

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
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    save.mutate();
  };
  return { current, setCurrent, password, setPassword, save, submit };
}
