import { type Minor, pickDefined } from '@budget/core';
import { Typography } from 'antd';
import { getAmountType, formatMoneyAmount } from '#src/lib/format.ts';

interface AmountProperties {
  readonly value: Minor;
  readonly currency?: string;
  readonly strong?: boolean;
  readonly show?: (amount: Minor, currency?: string) => string;
}

export function Amount({ value, currency, strong, show = formatMoneyAmount }: AmountProperties) {
  return (
    <Typography.Text type={getAmountType(value)} {...pickDefined({ strong })} style={{ whiteSpace: 'nowrap' }}>
      {show(value, currency)}
    </Typography.Text>
  );
}
