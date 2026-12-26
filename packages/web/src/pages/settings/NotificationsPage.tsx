import { Flex, Card } from 'antd';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { PushSwitch } from '#src/components/PushSwitch/PushSwitch.tsx';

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
