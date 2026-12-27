import { useQueryClient, useQuery, useMutation } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { useState } from 'react';
import { notifyError } from '#src/notify/notify.ts';
import { type AccessToken } from '@budget/core';

const KEY = ['access-tokens'];

export function useAccessTokens() {
  const queryClient = useQueryClient();
  const tokens = useQuery({ queryKey: KEY, queryFn: () => unwrap(client['access-tokens'].$get()) });
  const [isAdding, setIsAdding] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  const create = useMutation({
    mutationFn: (json: { name: string; canChange: boolean }) => unwrap(client['access-tokens'].$post({ json })),
    onSuccess: async (token) => {
      setMade(token.token);
      setIsAdding(false);
      await refresh();
    },
    onError: notifyError,
  });
  const revoke = useMutation({
    mutationFn: (token: AccessToken) => unwrap(client['access-tokens'][':id'].$delete({ param: { id: token.id } })),
    onSuccess: refresh,
    onError: notifyError,
  });
  const startAdding = () => {
    setIsAdding(true);
  };
  const stopAdding = () => {
    setIsAdding(false);
  };
  return { tokens, made, setMade, isAdding, startAdding, stopAdding, create, revoke };
}
