import { useQueryClient, useQuery, useMutation } from '@tanstack/react-query';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { useState } from 'react';
import { notifyError, notifySuccess } from '../../notify/notify.ts';
import { type AccessToken } from '@budget/core';

const KEY = ['access-tokens'];

export function useAccessTokens() {
  const queryClient = useQueryClient();
  const tokens = useQuery({ queryKey: KEY, queryFn: () => unwrap(client['access-tokens'].$get()) });
  const [name, setName] = useState('');
  const [canChange, setCanChange] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  const create = useMutation({
    mutationFn: () => unwrap(client['access-tokens'].$post({ json: { name: name.trim(), canChange } })),
    onSuccess: async (token) => {
      setMade(token.token);
      setName('');
      setCanChange(false);
      await refresh();
    },
    onError: notifyError,
  });
  const revoke = useMutation({
    mutationFn: (token: AccessToken) => unwrap(client['access-tokens'][':id'].$delete({ param: { id: token.id } })),
    onSuccess: async (_result, token) => {
      notifySuccess(`Revoked ${token.name}`);
      await refresh();
    },
    onError: notifyError,
  });
  return { tokens, name, setName, canChange, setCanChange, made, setMade, create, revoke };
}
