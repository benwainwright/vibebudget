import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { type NameFormProperties } from './NameForm.tsx';

export function useNameForm({ me }: NameFormProperties) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(me.name);
  const save = useMutation({
    mutationFn: () => unwrap(client.me.$patch({ json: { name } })),
    onSuccess: async (saved) => {
      setName(saved.name);
      notifySuccess(`You sign in as ${saved.name} now`);
      await Promise.all([['me'], ['users']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: notifyError,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    save.mutate();
  };
  return { name, setName, save, submit };
}
