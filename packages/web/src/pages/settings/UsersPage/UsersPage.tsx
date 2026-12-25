import { ConfirmRemoval } from './ConfirmRemoval/ConfirmRemoval.tsx';
import { AddUserPanel } from './AddUserPanel/AddUserPanel.tsx';
import { UserRow } from './UserRow/UserRow.tsx';

import { Flex, Button, Spin, Alert, Card } from 'antd';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';
import { UserAddOutlined } from '@ant-design/icons';
import { Muted } from '../../../components/Muted/Muted.tsx';

import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';

import { ResetPasswordForm } from './ResetPasswordForm/ResetPasswordForm.tsx';

import { useUsersPage } from './useUsersPage.ts';

export function UsersPage() {
  const { users, adding, setAdding, asked, setAsked, close, remove } = useUsersPage();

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
              <UserRow key={user.id} setAsked={setAsked} user={user} />
            ))}
          </Flex>
        </Card>
      )}
      <AddUserPanel adding={adding} setAdding={setAdding} />
      <SlideIn open={asked?.to === 'reset'} onClose={close} title={`New password for ${String(asked?.about.name)}`}>
        {asked && <ResetPasswordForm user={asked.about} onDone={close} />}
      </SlideIn>
      <ConfirmRemoval asked={asked} close={close} remove={remove} />
    </Flex>
  );
}
