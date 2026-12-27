import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { useBankStatus } from '#src/queries/use-queries.ts';
import { useState } from 'react';
import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { Flex } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { wasSentToMonzo } from '#src/lib/sent-to-monzo.ts';
import { Muted } from '#src/components/core/Muted.tsx';

interface SignInProperties {
  readonly quiet: boolean;
}

export function SignIn({ quiet }: SignInProperties) {
  const status = useBankStatus();
  const [starting, setStarting] = useState(false);
  if (status.isPending) {
    return <Loading />;
  }
  if (!status.data) {
    return <LoadFailed what="whether Monzo is set up" />;
  }
  if (!status.data.enabled) {
    return quiet ? null : <Notice type="info" title="Monzo isn’t set up on the server." />;
  }

  const start = async () => {
    setStarting(true);
    if (!(await wasSentToMonzo())) {
      setStarting(false);
    }
  };
  return (
    <Flex vertical gap={16} align="flex-start">
      <Muted>You’ll sign in at Monzo, then allow access in the Monzo app. Monzo asks you to approve access again every 90 days.</Muted>
      <ConnectedButton type="primary" loading={starting} onClick={() => void start()}>
        Continue to Monzo
      </ConnectedButton>
    </Flex>
  );
}
