import { FormPage } from '#src/components/FormPage.tsx';
import { Card } from 'antd';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { PushSwitch } from '#src/components/PushSwitch/PushSwitch.tsx';
import { NotificationChoices } from './NotificationChoices/NotificationChoices.tsx';

export function NotificationsPage() {
  return (
    <FormPage>
      <PageHeader title="Notifications" />
      <Card>
        <PushSwitch />
      </Card>
      <NotificationChoices />
    </FormPage>
  );
}
