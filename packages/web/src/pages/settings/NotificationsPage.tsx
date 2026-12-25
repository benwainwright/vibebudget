import { Card, Flex } from 'antd';
import { PushSwitch } from '../../components/PushSwitch.tsx';
import { PageHeader } from '../../ui.tsx';

export function NotificationsPage() {
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Notifications" />
      <Card>
        <PushSwitch />
      </Card>
    </Flex>
  );
}
