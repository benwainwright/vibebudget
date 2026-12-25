import { Alert, Button, Card, Flex, Spin } from 'antd';
import { useState } from 'react';
import { client, unwrap } from '../api.ts';
import { MonzoClientForm } from '../components/MonzoClientForm.tsx';
import { notifyError } from '../notify.ts';
import { useBankStatus, useMe } from '../queries.ts';
import { Muted, PageHeader } from '../ui.tsx';

/** Where the browser goes to approve access. Wrapped so tests can intercept it. */
export const browser = {
  go: (url: string) => {
    window.location.assign(url);
  },
};

/** Sends you to Monzo to approve access, for the first time or to renew it. Says so if that fails, returning false. */
export async function goToMonzo(): Promise<boolean> {
  try {
    const { link } = await unwrap(client.bank.links.$post({ json: { redirectOrigin: window.location.origin } }));
    browser.go(link);
    return true;
  } catch (error) {
    notifyError(error as Error);
    return false;
  }
}

export function LinkBankPage() {
  // Anyone but the first person has to set Monzo up before it can be linked.
  const me = useMe();
  const needsMonzoClient = me.data?.ownMonzoClient === false;
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Link Monzo" />
      {needsMonzoClient && (
        <Card title="Set up Monzo" style={{ maxWidth: 720 }}>
          <MonzoClientForm />
        </Card>
      )}
      <SignIn quiet={me.isPending || needsMonzoClient} />
      <div>
        <Button type="text" href="/accounts">
          Cancel
        </Button>
      </div>
    </Flex>
  );
}

/** The way to Monzo's sign-in page. `quiet` when there's something else to do if Monzo isn't set up. */
function SignIn({ quiet }: { quiet: boolean }) {
  const status = useBankStatus();
  const [starting, setStarting] = useState(false);
  if (!status.data) return <Spin />;
  if (!status.data.enabled) return quiet ? null : <Alert type="info" title="Monzo is not set up on the server." />;

  const start = async () => {
    setStarting(true);
    if (!(await goToMonzo())) setStarting(false);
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
