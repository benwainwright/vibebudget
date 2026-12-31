import type { Minor } from '@budget/core';
import { Typography } from 'antd';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { getLeftTone } from '#src/lib/left-tone.ts';

interface LeftAmountProperties {
  readonly available: Minor;
  readonly needs: Minor;
}

export function LeftAmount({ available, needs }: LeftAmountProperties) {
  return (
    <Typography.Text type={getLeftTone(available, needs)} style={{ whiteSpace: 'nowrap' }}>
      {formatMoneyAmount(available)}
    </Typography.Text>
  );
}
