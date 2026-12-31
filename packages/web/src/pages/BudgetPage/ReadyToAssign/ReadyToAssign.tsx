import { clsx } from 'clsx';
import styles from './ReadyToAssign.module.css';
import type { Minor } from '@budget/core';
import { Card, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

const BLANK = '\u{A0}';
const LEFT = { type: 'success', background: '#f6ffed', caption: 'Give these pounds a job' } as const;
const TOO_MUCH = { type: 'danger', background: '#fff5f5', caption: 'Assigned too much' } as const;
const NOTHING_LEFT = { type: 'secondary', background: '#f5f5f5', caption: 'All money assigned' } as const;
const LOADING = { type: 'secondary', background: '#f5f5f5', caption: 'Working it out' } as const;
const FAILED = { ...LOADING, caption: BLANK } as const;

function lookOf({ amount, hasFailed }: Pick<ReadyToAssignProperties, 'amount' | 'hasFailed'>) {
  if (amount === undefined) {
    return hasFailed ? FAILED : LOADING;
  }
  if (amount === 0) {
    return NOTHING_LEFT;
  }
  return amount > 0 ? LEFT : TOO_MUCH;
}

interface ReadyToAssignProperties {
  readonly amount: Minor | undefined;
  readonly isOutdated: boolean;
  readonly hasFailed: boolean;
}

export function ReadyToAssign({ amount, isOutdated, hasFailed }: ReadyToAssignProperties) {
  const { type, background, caption } = lookOf({ amount, hasFailed });
  const unknown = hasFailed ? '–' : '…';
  return (
    <Card size="small" style={{ background }} className={clsx(styles['readyToAssign'])} data-testid="ready-to-assign">
      <Typography.Text type={type} strong style={{ fontSize: '1.25rem', display: 'block' }}>
        <Outdated isOutdated={isOutdated}>{amount === undefined ? unknown : formatMoneyAmount(amount)}</Outdated>
      </Typography.Text>
      <Typography.Text strong style={{ display: 'block' }}>
        Ready to Assign
      </Typography.Text>
      <span className={styles['caption']}>
        <Muted small>{caption}</Muted>
      </span>
    </Card>
  );
}
