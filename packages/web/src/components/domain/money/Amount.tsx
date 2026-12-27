import { type Minor, definedOnly } from '@budget/core';
import { Typography } from 'antd';
import { amountType, money } from '#src/lib/format.ts';

interface AmountProperties {
  readonly value: Minor;
  readonly currency?: string;
  readonly strong?: boolean;
  readonly show?: (amount: Minor, currency?: string) => string;
}

export function Amount({ value, currency, strong, show = money }: AmountProperties) {
  return (
    <Typography.Text
      type={amountType(value)}
      {...definedOnly({ strong })}
      style={{ whiteSpace: 'nowrap' }}
    >
      {show(value, currency)}
    </Typography.Text>
  );
}
