import { useQueryClient, useQuery, useMutation } from '@tanstack/react-query';
import { queries } from '../../../queries/queries.ts';
import { useState } from 'react';
import { type User } from '@budget/core';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../notify/notify.ts';

export function useUsersPage() {
  const queryClient = useQueryClient();
  const users = useQuery(queries.users());
  const [adding, setAdding] = useState(false);
  const [asked, setAsked] = useState<{ about: User; to: 'reset' | 'remove' } | null>(null);
  const close = () => {
    setAsked(null);
  };
  const remove = useMutation({
    mutationFn: (user: User) => unwrap(client.users[':id'].$delete({ param: { id: user.id } })),
    onSuccess: async (_result, user) => {
      notifySuccess(`Removed ${user.name}`);
      await queryClient.invalidateQueries({ queryKey: queries.users().queryKey });
    },
    onError: notifyError,
  });
  return { users, adding, setAdding, asked, setAsked, close, remove };
}
