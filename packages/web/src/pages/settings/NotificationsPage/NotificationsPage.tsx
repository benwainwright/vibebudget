import { Flex, Card } from 'antd';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';
import { PushSwitch } from '../../../components/PushSwitch/PushSwitch.tsx';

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
