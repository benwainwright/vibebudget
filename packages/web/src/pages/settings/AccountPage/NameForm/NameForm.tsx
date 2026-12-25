import type { Me } from '@budget/core';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { Flex, Button } from 'antd';
import { TextField } from '../../../../components/TextField/TextField.tsx';

export function NameForm({ me }: { me: Me }) {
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
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16} align="start">
        <TextField
          label="Name"
          description="What you sign in with. Capitals don’t matter."
          value={name}
          onChange={setName}
          maxLength={100}
          required
        />
        <Button type="primary" htmlType="submit" loading={save.isPending} disabled={name.trim() === me.name}>
          Save name
        </Button>
      </Flex>
    </form>
  );
}
