import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { queries } from '../../../../queries/queries.ts';
import { Flex, Button } from 'antd';
import { FocusOnceOpen } from '../../../../components/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '../../../../components/TextField/TextField.tsx';
import { PasswordField } from '../../../../components/PasswordField/PasswordField.tsx';
import { Muted } from '../../../../components/Muted/Muted.tsx';

export function AddUserForm({ onDone }: { onDone: () => void }) {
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
  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate();
  };
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <FocusOnceOpen>
          <TextField label="Name" description="What they sign in with." value={name} onChange={setName} maxLength={100} required />
        </FocusOnceOpen>
        <PasswordField label="Password" value={password} onChange={setPassword} isNew />
        <Muted small>Tell them both. They can change them in Settings, under Your account.</Muted>
        <Button type="primary" htmlType="submit" loading={add.isPending}>
          Add user
        </Button>
      </Flex>
    </form>
  );
}
