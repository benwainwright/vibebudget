import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { Flex, Card, Button } from 'antd';
import { Loading } from '#src/components/core/Loading.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { MonzoClientForm } from '#src/components/domain/monzo/MonzoClientForm/MonzoClientForm.tsx';
import { SignIn } from './SignIn.tsx';
import { useLinkBankPage } from './useLinkBankPage.ts';

export function LinkBankPage() {
  const { isLoading, isNeedsMonzoClient } = useLinkBankPage();
  if (isLoading) {
    return (
      <Flex vertical gap={16}>
        <PageHeader title="Link Monzo" />
        <Loading />
      </Flex>
    );
  }
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Link Monzo" />
      {isNeedsMonzoClient && (
        <Card title={<CardTitle>Set up Monzo</CardTitle>} style={{ maxWidth: 720 }}>
          <MonzoClientForm />
        </Card>
      )}
      <SignIn quiet={isNeedsMonzoClient} />
      <div>
        <Button type="text" href="/settings/accounts">
          Cancel
        </Button>
      </div>
    </Flex>
  );
}
