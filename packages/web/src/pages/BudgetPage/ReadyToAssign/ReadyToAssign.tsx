import { clsx } from 'clsx';
import styles from './ReadyToAssign.module.css';
import type { Minor } from '@budget/core';
import { Card, Typography } from 'antd';
import { Muted } from '../../../components/Muted.tsx';
import { money } from '../../../lib/format.ts';

const LEFT = { type: 'success', background: '#f6ffed', caption: 'Give these pounds a job' } as const;
const TOO_MUCH = { type: 'danger', background: '#fff5f5', caption: 'You have assigned more than you have' } as const;
const NOTHING_LEFT = { type: 'secondary', background: '#f5f5f5', caption: 'All money assigned' } as const;

function lookOf(amount: Minor) {
  if (amount === 0) {
    return NOTHING_LEFT;
  }
  return amount > 0 ? LEFT : TOO_MUCH;
}

interface ReadyToAssignProperties {
  readonly amount: Minor;
}

export function ReadyToAssign({ amount }: ReadyToAssignProperties) {
  const { type, background, caption } = lookOf(amount);
  return (
    <Card size="small" style={{ background }} className={clsx(styles['readyToAssign'])} data-testid="ready-to-assign">
      <Typography.Text type={type} strong style={{ fontSize: 20, display: 'block' }}>
        {money(amount)}
      </Typography.Text>
      <Typography.Text strong style={{ display: 'block' }}>
        Ready to Assign
      </Typography.Text>
      <Muted small>{caption}</Muted>
    </Card>
  );
}
