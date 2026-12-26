import { Flex } from 'antd';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { ConnectClaude } from '#src/components/ConnectClaude.tsx';
import { AccessTokens } from '#src/components/AccessTokens/AccessTokens.tsx';

export function AccessPage() {
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Access from other programs" />
      <ConnectClaude />
      <AccessTokens />
    </Flex>
  );
}
