import { useQueryClient, useQuery, useMutation } from '@tanstack/react-query';
import { queries } from '../../../queries/queries.ts';
import { useState } from 'react';
import type { User } from '@budget/core';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../notify/notify.ts';
import { Flex, Button, Spin, Alert, Card, Typography, Tag } from 'antd';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';
import { UserAddOutlined } from '@ant-design/icons';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { formatDate } from '../../../lib/format.ts';
import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { AddUserForm } from './AddUserForm/AddUserForm.tsx';
import { ResetPasswordForm } from './ResetPasswordForm/ResetPasswordForm.tsx';
import { ConfirmPanel } from '../../../components/ConfirmPanel/ConfirmPanel.tsx';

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
