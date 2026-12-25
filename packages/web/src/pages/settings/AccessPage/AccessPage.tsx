import { Flex } from 'antd';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';
import { AccessTokens } from '../../../components/AccessTokens/AccessTokens.tsx';

export function AccessPage() {
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Access from other programs" />
      <AccessTokens />
    </Flex>
  );
}
