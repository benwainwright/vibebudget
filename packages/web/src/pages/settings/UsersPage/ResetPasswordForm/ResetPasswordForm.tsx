import type { User } from '@budget/core';
import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { Flex, Button } from 'antd';
import { FocusOnceOpen } from '../../../../components/FocusOnceOpen/FocusOnceOpen.tsx';
import { PasswordField } from '../../../../components/PasswordField/PasswordField.tsx';
import { Muted } from '../../../../components/Muted/Muted.tsx';

export function ResetPasswordForm({ user, onDone }: { user: User; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const reset = useMutation({
    mutationFn: () => unwrap(client.users[':id'].password.$post({ param: { id: user.id }, json: { password } })),
    onSuccess: () => {
      notifySuccess(`${user.name} has a new password`);
      onDone();
    },
    onError: notifyError,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    reset.mutate();
  };
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <FocusOnceOpen>
          <PasswordField label="New password" value={password} onChange={setPassword} isNew />
        </FocusOnceOpen>
        <Muted small>It signs them out everywhere, so tell them what it is.</Muted>
        <Button type="primary" htmlType="submit" loading={reset.isPending}>
          Set password
        </Button>
      </Flex>
    </form>
  );
}
