import { hasText, type Account } from '@budget/core';
import { Flex, Tag, Typography } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import { formatDate } from './BalanceCheck/BalanceCheck.tsx';
import { WebhookStatusLine } from './WebhookStatusLine/WebhookStatusLine.tsx';

interface LinkedStatusProperties {
  readonly accountId: string;
  readonly bank: NonNullable<Account['bank']>;
}

export function LinkedStatus({ accountId, bank }: LinkedStatusProperties) {
  const isExpired = bank.status === 'expired';
  return (
    <Flex vertical align="flex-start">
      <Typography.Text>Monzo</Typography.Text>
      <Muted small>{hasText(bank.lastSyncedAt) ? `Synced ${new Date(bank.lastSyncedAt).toLocaleString('en-GB')}` : 'Not synced yet'}</Muted>
      <WebhookStatusLine accountId={accountId} />
      {isExpired && <Tag color="orange">Reconnect needed</Tag>}
      {!isExpired && hasText(bank.accessExpiresAt) && <Muted small>Reconnect by {formatDate(bank.accessExpiresAt)}</Muted>}
    </Flex>
  );
}
