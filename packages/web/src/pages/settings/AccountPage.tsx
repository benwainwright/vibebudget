import type { Me } from '@budget/core';
import { Alert, Button, Card, Flex, Spin } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, tokenStore, unwrap } from '../../api.ts';
import { MonzoClientForm } from '../../components/MonzoClientForm.tsx';
import { PasswordField } from '../../components/PasswordField.tsx';
import { notifyError, notifySuccess } from '../../notify.ts';
import { useMe } from '../../queries.ts';
import { PageHeader, TextField } from '../../ui.tsx';

function NameForm({ me }: { me: Me }) {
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

function PasswordForm() {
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

/** Your name, password and, for anyone but the first person, Monzo client. */
export function AccountPage() {
  const me = useMe();
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Your account" />
      {me.isPending && <Spin />}
      {me.error && <Alert type="error" title={me.error.message} />}
      {me.data && (
        <>
          <Card>
            <NameForm me={me.data} />
          </Card>
          <Card title="Password">
            <PasswordForm />
          </Card>
          {me.data.ownMonzoClient !== null && (
            <Card title={me.data.ownMonzoClient ? 'Change your Monzo client' : 'Set up Monzo'}>
              <MonzoClientForm />
            </Card>
          )}
        </>
      )}
    </Flex>
  );
}
