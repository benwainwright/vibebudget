import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { tokenStore } from '../../../../api/token-store.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { Flex, Button } from 'antd';
import { PasswordField } from '../../../../components/PasswordField/PasswordField.tsx';

export function PasswordForm() {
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
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16} align="start">
        <PasswordField label="Current password" value={current} onChange={setCurrent} />
        <PasswordField label="New password" value={password} onChange={setPassword} isNew />
        <Button type="primary" htmlType="submit" loading={save.isPending}>
          Change password
        </Button>
      </Flex>
    </form>
  );
}
