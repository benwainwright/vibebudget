import { type Minor, definedOnly } from '@budget/core';
import { Typography } from 'antd';
import { amountType, money } from '../../lib/format.ts';

interface AmountProperties {
  readonly value: Minor;
  readonly currency?: string;
  readonly strong?: boolean;
}

export function Amount({ value, currency, strong }: AmountProperties) {
  return (
    <Typography.Text type={amountType(value)} {...definedOnly({ strong })} style={{ whiteSpace: 'nowrap' }}>
      {money(value, currency)}
    </Typography.Text>
  );
}
