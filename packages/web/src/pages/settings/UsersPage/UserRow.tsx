import { datePartOf, type User } from '@budget/core';
import { Flex, Typography, Tag } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate } from '#src/lib/format.ts';
import { UserButtons } from './UserButtons.tsx';
import type { useUsersPage } from './useUsersPage.ts';

interface UserRowProperties extends Pick<ReturnType<typeof useUsersPage>, 'setAsked'> {
  readonly user: User;
}

export function UserRow({ setAsked, user }: Readonly<UserRowProperties>) {
  return (
    <Flex
      justify="space-between"
      align="center"
      gap={12}
      wrap
      role="listitem"
      aria-label={user.name}
    >
      <Flex vertical gap={2}>
        <Flex gap={8} align="center">
          <Typography.Text strong>{user.name}</Typography.Text>
          {user.isAdmin && <Tag color="blue">Admin</Tag>}
        </Flex>
        <Muted small>Added {formatDate(datePartOf(user.createdAt))}</Muted>
      </Flex>
      {!user.isAdmin && <UserButtons setAsked={setAsked} user={user} />}
    </Flex>
  );
}
