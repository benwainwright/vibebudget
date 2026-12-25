import type { User } from '@budget/core';
import { Flex, Button } from 'antd';
import type { useUsersPage } from '../useUsersPage.ts';

interface UserButtonsProperties extends Pick<ReturnType<typeof useUsersPage>, 'setAsked'> {
  readonly user: User;
}

export function UserButtons({ setAsked, user }: Readonly<UserButtonsProperties>) {
  return (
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
  );
}
