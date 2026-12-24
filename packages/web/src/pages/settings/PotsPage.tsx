import { Flex } from 'antd';
import { PotsPanel } from '../../components/PotsPanel.tsx';
import { PageHeader } from '../../ui.tsx';

/** How Monzo pots follow the budget, and when auto budget runs by itself. */
export function PotsPage() {
  return (
    <Flex vertical gap={16} style={{ maxWidth: 960 }}>
      <PageHeader title="Monzo pots" />
      <PotsPanel />
    </Flex>
  );
}
