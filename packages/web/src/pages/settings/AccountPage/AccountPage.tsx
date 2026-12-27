import { FormPage } from '#src/components/FormPage.tsx';
import { Loading } from '#src/components/Loading.tsx';
import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { Card } from 'antd';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { NameForm } from './NameForm/NameForm.tsx';
import { PasswordForm } from './PasswordForm/PasswordForm.tsx';
import { MonzoClientForm } from '#src/components/MonzoClientForm/MonzoClientForm.tsx';
import { useAccountPage } from './useAccountPage.ts';

export function AccountPage() {
  const { me } = useAccountPage();
  return (
    <FormPage>
      <PageHeader title="Your account" />
      {me.isPending && <Loading />}
      {me.error && <LoadFailed what="your sign-in details" />}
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
    </FormPage>
  );
}
