import { Button, Flex } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import { describeMessage } from './describe-message.ts';
import styles from './WebhookStatusLine.module.css';
import { LiveUpdates } from './LiveUpdates.tsx';
import { useWebhookStatusLine } from './useWebhookStatusLine.ts';

export interface WebhookStatusLineProperties {
  readonly accountId: string;
}

export function WebhookStatusLine({ accountId }: WebhookStatusLineProperties) {
  const { check, status, isLoading } = useWebhookStatusLine({ accountId });
  if (isLoading) {
    return <div className={styles['waiting']} />;
  }
  if (!status) {
    return null;
  }
  return (
    <Flex vertical align="flex-start" data-testid={`webhook-${accountId}`}>
      <LiveUpdates status={status} />
      <Muted small>{describeMessage(status.lastMessage)}</Muted>
      <Button
        size="small"
        type="link"
        style={{ padding: 0 }}
        loading={check.isPending}
        onClick={() => {
          check.mutate();
        }}
      >
        Check live updates
      </Button>
    </Flex>
  );
}
