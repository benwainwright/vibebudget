import type { User } from '@budget/core';
import { UserAddOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Spin, Tag, Typography } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../../api.ts';
import { PasswordField } from '../../components/PasswordField.tsx';
import { ConfirmPanel, FocusOnceOpen, SlideIn } from '../../components/SlideIn.tsx';
import { formatDate } from '../../format.ts';
import { notifyError, notifySuccess } from '../../notify.ts';
import { queries } from '../../queries.ts';
import { Muted, PageHeader, TextField } from '../../ui.tsx';

function AddUserForm({ onDone }: { onDone: () => void }) {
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

function ResetPasswordForm({ user, onDone }: { user: User; onDone: () => void }) {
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

/** Everyone who can sign in, for the admin to add to. Nothing of anyone's budget shows here. */
export function UsersPage() {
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

  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader
        title="Users"
        extra={
          <Button
            type="primary"
            icon={<UserAddOutlined aria-hidden />}
            onClick={() => {
              setAdding(true);
            }}
          >
            Add user
          </Button>
        }
      />
      <Muted>Everyone here has their own budget, accounts and settings, which nobody else sees in the app.</Muted>
      {users.isPending && <Spin />}
      {users.error && <Alert type="error" title={users.error.message} />}
      {users.data && (
        <Card>
          <Flex vertical gap={16} role="list" aria-label="Users">
            {users.data.map((user) => (
              <Flex key={user.id} justify="space-between" align="center" gap={12} wrap role="listitem" aria-label={user.name}>
                <Flex vertical gap={2}>
                  <Flex gap={8} align="center">
                    <Typography.Text strong>{user.name}</Typography.Text>
                    {user.isAdmin && <Tag color="blue">Admin</Tag>}
                  </Flex>
                  <Muted small>Added {formatDate(user.createdAt.slice(0, 10))}</Muted>
                </Flex>
                {!user.isAdmin && (
                  <Flex gap={8}>
                    <Button
                      size="small"
                      onClick={() => {
                        setAsked({ about: user, to: 'reset' });
                      }}
                    >
                      Reset password
                    </Button>
                    <Button
                      size="small"
                      danger
                      onClick={() => {
                        setAsked({ about: user, to: 'remove' });
                      }}
                    >
                      Remove
                    </Button>
                  </Flex>
                )}
              </Flex>
            ))}
          </Flex>
        </Card>
      )}
      <SlideIn
        open={adding}
        onClose={() => {
          setAdding(false);
        }}
        title="Add user"
      >
        <AddUserForm
          onDone={() => {
            setAdding(false);
          }}
        />
      </SlideIn>
      <SlideIn open={asked?.to === 'reset'} onClose={close} title={`New password for ${String(asked?.about.name)}`}>
        {asked && <ResetPasswordForm user={asked.about} onDone={close} />}
      </SlideIn>
      <ConfirmPanel
        open={asked?.to === 'remove'}
        title={`Remove ${String(asked?.about.name)}?`}
        confirmText="Remove for good"
        cancelText="Keep"
        danger
        onClose={close}
        onConfirm={() => {
          remove.mutate((asked as { about: User }).about);
        }}
      >
        This deletes their whole budget as well, and can’t be undone. If they want to keep it, they can export it first, in Settings under
        Import and export.
      </ConfirmPanel>
    </Flex>
  );
}
