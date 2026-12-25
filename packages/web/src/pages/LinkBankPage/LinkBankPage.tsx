import { useMe } from '../../queries/use-queries.ts';
import { Flex, Card, Button } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { MonzoClientForm } from '../../components/MonzoClientForm/MonzoClientForm.tsx';
import { SignIn } from './SignIn/SignIn.tsx';

export function LinkBankPage() {
  const me = useMe();
  const isNeedsMonzoClient = me.data?.ownMonzoClient === false;
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Link Monzo" />
      {isNeedsMonzoClient && (
        <Card title="Set up Monzo" style={{ maxWidth: 720 }}>
          <MonzoClientForm />
        </Card>
      )}
      <SignIn quiet={me.isPending || isNeedsMonzoClient} />
      <div>
        <Button type="text" href="/accounts">
          Cancel
        </Button>
      </div>
    </Flex>
  );
}
