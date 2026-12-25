import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { queries } from '../../../../queries/queries.ts';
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
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    add.mutate();
  };
  return { name, setName, password, setPassword, add, submit };
}
