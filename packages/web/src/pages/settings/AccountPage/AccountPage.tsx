import { Flex, Spin, Alert, Card } from 'antd';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';
import { NameForm } from './NameForm/NameForm.tsx';
import { PasswordForm } from './PasswordForm/PasswordForm.tsx';
import { MonzoClientForm } from '../../../components/MonzoClientForm/MonzoClientForm.tsx';
import { useAccountPage } from './useAccountPage.ts';

export function AccountPage() {
  const { me } = useAccountPage();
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
