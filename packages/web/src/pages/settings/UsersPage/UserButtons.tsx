import { DeleteOutlined, KeyOutlined } from '@ant-design/icons';
import type { User } from '@budget/core';
import { MoreMenu } from '#src/components/core/MoreMenu/MoreMenu.tsx';
import type { useUsersPage } from './useUsersPage.ts';

interface UserButtonsProperties extends Pick<ReturnType<typeof useUsersPage>, 'setAsked'> {
  readonly user: User;
}

export function UserButtons({ setAsked, user }: Readonly<UserButtonsProperties>) {
  const ask = (to: 'reset' | 'remove') => () => {
    setAsked({ about: user, to });
  };
  return (
    <MoreMenu
      name={user.name}
      items={[
        {
          key: 'reset',
          icon: <KeyOutlined aria-hidden />,
          label: 'Reset password',
          onChoose: ask('reset'),
        },
        {
          key: 'delete',
          icon: <DeleteOutlined aria-hidden />,
          label: 'Delete',
          danger: true,
          onChoose: ask('remove'),
        },
      ]}
    />
  );
}
