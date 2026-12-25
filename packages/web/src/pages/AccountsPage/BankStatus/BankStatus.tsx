import type { Account } from '@budget/core';
import { Flex, Typography, Tag } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { WebhookStatusLine } from '../WebhookStatusLine/WebhookStatusLine.tsx';
import { formatDate } from '../BalanceCheck/BalanceCheck.tsx';

interface BankStatusProperties {
  readonly account: Account;
}

export function BankStatus({ account }: BankStatusProperties) {
  return account.bank ? (
    <Flex vertical align="flex-start">
      <Typography.Text>Monzo</Typography.Text>
      <Muted small>
        {account.bank.lastSyncedAt ? `Synced ${new Date(account.bank.lastSyncedAt).toLocaleString('en-GB')}` : 'Not synced yet'}
      </Muted>
      <WebhookStatusLine accountId={account.id} />
      {account.bank.status === 'expired' ? (
        <Tag color="orange">Reconnect needed</Tag>
      ) : (
        account.bank.accessExpiresAt && <Muted small>Reconnect by {formatDate(account.bank.accessExpiresAt)}</Muted>
      )}
    </Flex>
  ) : account.lastSyncedAt ? (
    <span title="Link Monzo again to carry on syncing from here">
      <Muted small>Not linked · synced to {formatDate(account.lastSyncedAt)}</Muted>
    </span>
  ) : (
    <Muted>Manual</Muted>
  );
}
