import type { AccessToken } from '@budget/core';
import { Flex, Typography, Tag, Popconfirm, Button } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { formatDate } from '../../../lib/format.ts';

export function TokenRow({ token, onRevoke }: { token: AccessToken; onRevoke: () => void }) {
  return (
    <Flex justify="space-between" align="center" gap={12} wrap role="listitem" aria-label={token.name}>
      <Flex vertical gap={2}>
        <Flex gap={8} align="center">
          <Typography.Text strong>{token.name}</Typography.Text>
          <Tag color={token.canChange ? 'orange' : 'blue'}>{token.canChange ? 'Can change data' : 'Read only'}</Tag>
        </Flex>
        <Muted small>
          Made {formatDate(token.createdAt.slice(0, 10))} ·{' '}
          {token.lastUsedAt ? `last used ${formatDate(token.lastUsedAt.slice(0, 10))}` : 'never used'}
        </Muted>
      </Flex>
      <Popconfirm
        title={`Revoke ${token.name}?`}
        description="Anything using it stops working."
        okText="Revoke"
        okButtonProps={{ danger: true }}
        onConfirm={onRevoke}
      >
        <Button danger size="small">
          Revoke
        </Button>
      </Popconfirm>
    </Flex>
  );
}
