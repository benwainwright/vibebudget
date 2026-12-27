import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { FormPage } from '#src/components/core/FormPage.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Card } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { NameForm } from './NameForm/NameForm.tsx';
import { PasswordForm } from './PasswordForm/PasswordForm.tsx';
import { MonzoClientForm } from '#src/components/domain/monzo/MonzoClientForm/MonzoClientForm.tsx';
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
          <Card title={<CardTitle>Password</CardTitle>}>
            <PasswordForm />
          </Card>
          {me.data.ownMonzoClient !== null && (
            <Card
              title={
                <CardTitle>
                  {me.data.ownMonzoClient ? 'Change your Monzo client' : 'Set up Monzo'}
                </CardTitle>
              }
            >
              <MonzoClientForm />
            </Card>
          )}
        </>
      )}
    </FormPage>
  );
}
