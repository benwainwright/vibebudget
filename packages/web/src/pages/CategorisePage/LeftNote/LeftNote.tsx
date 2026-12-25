import type { Minor } from '@budget/core';
import { billsLeft } from '../../../budget/bill-risk.ts';
import { Typography } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import { money } from '../../../lib/format.ts';
import { RiskNote } from '../../../components/RiskNote/RiskNote.tsx';
import { Muted } from '../../../components/Muted/Muted.tsx';

interface LeftNoteProperties {
  readonly left: Minor;
  readonly risk: ReturnType<typeof billsLeft>;
}

export function LeftNote({ left, risk }: LeftNoteProperties) {
  if (left < 0) {
    return (
      <Typography.Text type="danger" style={{ fontSize: 12 }}>
        <WarningOutlined aria-hidden /> Would be {money(-left)} overspent
      </Typography.Text>
    );
  }
  if (risk) return <RiskNote risk={risk} />;
  return <Muted small>{money(left)} left after this</Muted>;
}
