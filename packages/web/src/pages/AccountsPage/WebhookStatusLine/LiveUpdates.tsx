import { required, hasText } from '@budget/core';
import { Tag } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import { formatTime } from './format-time.ts';
import type { WebhookStatus } from './useWebhookStatusLine.ts';

interface LiveUpdatesProperties {
  readonly status: WebhookStatus;
}

export function LiveUpdates({ status }: LiveUpdatesProperties) {
  if (hasText(status.error)) {
    return (
      <Tag color="red" title={status.error} style={{ whiteSpace: 'normal' }}>
        Live updates failing: {status.error}
      </Tag>
    );
  }
  if (!hasText(status.address)) {
    return <Tag color="orange">Live updates not set up</Tag>;
  }
  return (
    <Muted small>
      Live updates to {new URL(status.address).host}, checked {formatTime(required(status.checkedAt))}
    </Muted>
  );
}
