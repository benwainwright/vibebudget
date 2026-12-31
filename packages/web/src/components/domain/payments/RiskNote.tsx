import type { findBillRisk } from '#src/budget/bill-risk.ts';
import { Typography } from 'antd';
import { WarningOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';

interface RiskNoteProperties {
  readonly risk: NonNullable<ReturnType<typeof findBillRisk>>;
}

export function RiskNote({ risk }: RiskNoteProperties) {
  if (risk.atRisk) {
    return (
      <Typography.Text type="warning" style={{ fontSize: '0.75rem' }}>
        <WarningOutlined aria-hidden /> Puts {risk.atRisk.name} at risk, due {formatDate(risk.atRisk.date)}: its bills would be{' '}
        {formatMoneyAmount(risk.short)} short
      </Typography.Text>
    );
  }
  return (
    <Typography.Text type="success" style={{ fontSize: '0.75rem' }}>
      <CheckCircleOutlined aria-hidden /> Its {formatMoneyAmount(risk.needed)} of bills stay covered. {formatMoneyAmount(risk.spare)} is
      spare.
    </Typography.Text>
  );
}
