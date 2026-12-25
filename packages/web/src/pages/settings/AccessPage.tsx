import { Flex } from 'antd';
import { AccessTokens } from '../../components/AccessTokens.tsx';
import { PageHeader } from '../../ui.tsx';

export function AccessPage() {
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Access from other programs" />
      <AccessTokens />
    </Flex>
  );
}
