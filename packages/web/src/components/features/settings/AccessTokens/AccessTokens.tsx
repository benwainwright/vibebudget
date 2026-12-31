import { PlusOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Typography } from 'antd';
import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { NewToken } from './NewToken.tsx';
import { TokenForm } from './TokenForm.tsx';
import { TokenList } from './TokenList.tsx';
import { useAccessTokens } from './useAccessTokens.ts';

export function AccessTokens() {
  const { tokens, made, setMade, isAdding, startAdding, stopAdding, create, revoke } = useAccessTokens();

  return (
    <Card title={<CardTitle>Access tokens</CardTitle>}>
      <Flex vertical gap={16}>
        <HowThisWorks>
          An access token lets an app or script use this app’s API, as if signed in, by sending it as{' '}
          <Typography.Text code>Authorization: Bearer …</Typography.Text>. Keep it secret. A read-only token can’t change anything, and no
          token can make or revoke tokens.
        </HowThisWorks>
        <NewToken made={made} setMade={setMade} />
        {tokens.isLoadingError && <LoadFailed what="your access tokens" />}
        {tokens.isPending && <Loading rows={2} />}
        {tokens.data?.length === 0 && <Muted small>No tokens yet.</Muted>}
        <TokenList tokens={tokens} revoke={revoke} />
        <Flex justify="flex-end">
          <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={startAdding}>
            Add token
          </Button>
        </Flex>
      </Flex>
      <SlideIn open={isAdding} title="Add token" onClose={stopAdding}>
        <TokenForm create={create} onCancel={stopAdding} />
      </SlideIn>
    </Card>
  );
}
