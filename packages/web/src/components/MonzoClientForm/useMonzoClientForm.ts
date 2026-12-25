import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { notifySuccess, notifyError } from '../../notify/notify.ts';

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
      await Promise.all([['me'], ['bank-status']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: notifyError,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    save.mutate();
  };
  return { clientId, setClientId, clientSecret, setClientSecret, save, submit };
}
