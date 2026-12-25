import { Flex } from 'antd';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';
import { PotsPanel } from '../../../components/PotsPanel/PotsPanel.tsx';

export function PotsPage() {
  return (
    <Flex vertical gap={16} style={{ maxWidth: 960 }}>
      <PageHeader title="Monzo pots" />
      <PotsPanel />
    </Flex>
  );
}
