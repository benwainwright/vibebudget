import { UserAddOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import type { useUsersPage } from './useUsersPage.ts';

type UsersHeaderProperties = Readonly<Pick<ReturnType<typeof useUsersPage>, 'setAdding'>>;

export function UsersHeader({ setAdding }: UsersHeaderProperties) {
  return (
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
  );
}
