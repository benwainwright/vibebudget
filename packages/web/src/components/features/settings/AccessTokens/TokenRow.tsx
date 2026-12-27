import { type AccessToken, datePartOf, hasText } from '@budget/core';
import { Flex, Typography, Tag } from 'antd';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate } from '#src/lib/format.ts';

interface TokenRowProperties {
  readonly token: AccessToken;
  readonly onRevoke: () => void;
}

export function TokenRow({ token, onRevoke }: TokenRowProperties) {
  return (
    <Flex
      justify="space-between"
      align="center"
      gap={12}
      wrap
      role="listitem"
      aria-label={token.name}
    >
      <Flex vertical gap={2}>
        <Flex gap={8} align="center">
          <Typography.Text strong>{token.name}</Typography.Text>
          <Tag color={token.canChange ? 'orange' : 'blue'}>
            {token.canChange ? 'Can change data' : 'Read only'}
          </Tag>
        </Flex>
        <Muted small>
          Made {formatDate(datePartOf(token.createdAt))} ·{' '}
          {hasText(token.lastUsedAt)
            ? `last used ${formatDate(datePartOf(token.lastUsedAt))}`
            : 'never used'}
        </Muted>
      </Flex>
      <DeleteButton
        label={`Revoke ${token.name}`}
        verb="Revoke"
        hasLabel
        warning={`Revoke ${token.name}? Anything using it stops working.`}
        onConfirm={onRevoke}
      />
    </Flex>
  );
}
