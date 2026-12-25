import { Tag } from 'antd';
import { Muted } from '../../../components/Muted.tsx';
import { formatTime } from './format-time.ts';
import type { WebhookStatus } from './useWebhookStatusLine.ts';

interface LiveUpdatesProperties {
  readonly status: WebhookStatus;
}

export function LiveUpdates({ status }: LiveUpdatesProperties) {
  if (status.error) {
    return (
      <Tag color="red" title={status.error}>
        Live updates failing: {status.error}
      </Tag>
    );
  }
  if (!status.address) {
    return <Tag color="orange">Live updates not set up</Tag>;
  }
  return (
    <Muted small>
      Live updates to {new URL(status.address).host}, checked {formatTime(status.checkedAt as string)}
    </Muted>
  );
}
