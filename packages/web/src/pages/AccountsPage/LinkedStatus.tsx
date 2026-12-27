import type { Account } from '@budget/core';
import { Tag } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { linkStatus } from './link-status.ts';

interface LinkedStatusProperties {
  readonly bank: NonNullable<Account['bank']>;
}

export function LinkedStatus({ bank }: LinkedStatusProperties) {
  const { text, isUrgent } = linkStatus(bank, new Date());
  return isUrgent ? <Tag color="orange">{text}</Tag> : <Muted small>{text}</Muted>;
}
