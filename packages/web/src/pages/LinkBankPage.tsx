import { Alert, Button, Card, Flex, Spin } from 'antd';
import { useState } from 'react';
import { client, unwrap } from '../api.ts';
import { MonzoClientForm } from '../components/MonzoClientForm.tsx';
import { notifyError } from '../notify.ts';
import { useBankStatus, useMe } from '../queries.ts';
import { Muted, PageHeader } from '../ui.tsx';

export const browser = {
  go: (url: string) => {
    location.assign(url);
  },
};

export async function wasSentToMonzo(): Promise<boolean> {
  try {
    const { link } = await unwrap(client.bank.links.$post({ json: { redirectOrigin: location.origin } }));
    browser.go(link);
    return true;
  } catch (error) {
    notifyError(error as Error);
    return false;
  }
}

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

function SignIn({ quiet }: { quiet: boolean }) {
  const status = useBankStatus();
  const [starting, setStarting] = useState(false);
  if (!status.data) return <Spin />;
  if (!status.data.enabled) return quiet ? null : <Alert type="info" title="Monzo is not set up on the server." />;

  const start = async () => {
    setStarting(true);
    if (!(await wasSentToMonzo())) setStarting(false);
  };
  return (
    <Flex vertical gap={16} align="flex-start">
      <Muted>You'll sign in at Monzo, then allow access in the Monzo app. Monzo asks you to approve access again every 90 days.</Muted>
      <Button type="primary" loading={starting} onClick={start}>
        Continue to Monzo
      </Button>
    </Flex>
  );
}
