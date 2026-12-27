import { FormPage } from '#src/components/core/FormPage.tsx';
import { Card } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { PushSwitch } from '#src/components/features/settings/PushSwitch/PushSwitch.tsx';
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
