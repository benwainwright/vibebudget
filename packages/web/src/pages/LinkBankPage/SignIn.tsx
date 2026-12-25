import { useBankStatus } from '../../queries/use-queries.ts';
import { useState } from 'react';
import { Spin, Alert, Flex, Button } from 'antd';
import { wasSentToMonzo } from '../../lib/sent-to-monzo.ts';
import { Muted } from '../../components/Muted.tsx';

interface SignInProperties {
  readonly quiet: boolean;
}

export function SignIn({ quiet }: SignInProperties) {
  const status = useBankStatus();
  const [starting, setStarting] = useState(false);
  if (!status.data) {
    return <Spin />;
  }
  if (!status.data.enabled) {
    return quiet ? null : <Alert type="info" title="Monzo is not set up on the server." />;
  }

  const start = async () => {
    setStarting(true);
    if (!(await wasSentToMonzo())) {
      setStarting(false);
    }
  };
  return (
    <Flex vertical gap={16} align="flex-start">
      <Muted>You'll sign in at Monzo, then allow access in the Monzo app. Monzo asks you to approve access again every 90 days.</Muted>
      <Button type="primary" loading={starting} onClick={() => void start()}>
        Continue to Monzo
      </Button>
    </Flex>
  );
}
