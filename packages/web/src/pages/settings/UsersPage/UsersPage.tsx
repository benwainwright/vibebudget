import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { ConfirmRemoval } from './ConfirmRemoval.tsx';
import { AddUserPanel } from './AddUserPanel.tsx';
import { UserRow } from './UserRow.tsx';

import { Flex, Card } from 'antd';
import { UsersHeader } from './UsersHeader.tsx';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';

import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';

import { ResetPasswordForm } from './ResetPasswordForm/ResetPasswordForm.tsx';

import { useUsersPage } from './useUsersPage.ts';

export function UsersPage() {
  const { users, adding, setAdding, asked, setAsked, close, remove } = useUsersPage();

  return (
    <Flex vertical gap={16}>
      <UsersHeader setAdding={setAdding} />
      <HowThisWorks>
        Everyone here has their own budget, accounts and settings, which nobody else sees in the
        app.
      </HowThisWorks>
      {users.isPending && <Loading />}
      {users.error && <LoadFailed what="the users" error={users.error} />}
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
      <SlideIn
        open={asked?.to === 'reset'}
        onClose={close}
        title={`Reset password for ${String(asked?.about.name)}`}
      >
        {asked && <ResetPasswordForm user={asked.about} onDone={close} />}
      </SlideIn>
      <ConfirmRemoval asked={asked} close={close} remove={remove} />
    </Flex>
  );
}
