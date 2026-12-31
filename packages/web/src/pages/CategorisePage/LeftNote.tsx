import type { Minor } from '@budget/core';
import type { findBillsLeft } from '#src/budget/bill-risk.ts';
import { Typography } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { RiskNote } from '#src/components/domain/payments/RiskNote.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

interface LeftNoteProperties {
  readonly left: Minor;
  readonly risk: ReturnType<typeof findBillsLeft>;
}

export function LeftNote({ left, risk }: LeftNoteProperties) {
  if (left < 0) {
    return (
      <Typography.Text type="danger" style={{ fontSize: '0.75rem' }}>
        <WarningOutlined aria-hidden /> Would be {formatMoneyAmount(-left)} overspent
      </Typography.Text>
    );
  }
  if (risk) {
    return <RiskNote risk={risk} />;
  }
  return <Muted small>{formatMoneyAmount(left)} left after this</Muted>;
}
