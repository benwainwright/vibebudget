import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { TokenList } from './TokenList.tsx';
import { TokenForm } from './TokenForm.tsx';
import { NewToken } from './NewToken.tsx';
import { Card, Flex, Typography } from 'antd';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

import { useAccessTokens } from './useAccessTokens.ts';

export function AccessTokens() {
  const { tokens, name, setName, canChange, setCanChange, made, setMade, create, revoke } =
    useAccessTokens();

  return (
    <Card>
      <Flex vertical gap={16}>
        <HowThisWorks>
          An access token lets a program or script use this app’s API, as if signed in, by sending
          it as <Typography.Text code>Authorization: Bearer …</Typography.Text>. Keep it secret. A
          read-only token can’t change anything, and no token can make or revoke tokens.
        </HowThisWorks>
        <NewToken made={made} setMade={setMade} />
        <TokenForm
          name={name}
          setName={setName}
          canChange={canChange}
          setCanChange={setCanChange}
          create={create}
        />
        {tokens.error && <LoadFailed what="your access tokens" />}
        {tokens.data?.length === 0 && <Muted small>No tokens yet.</Muted>}
        <TokenList tokens={tokens} revoke={revoke} />
      </Flex>
    </Card>
  );
}
