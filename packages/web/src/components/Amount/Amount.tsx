import { type Minor, definedOnly } from '@budget/core';
import { Typography } from 'antd';
import { amountType, money } from '../../lib/format.ts';

export function Amount({ value, currency, strong }: { value: Minor; currency?: string; strong?: boolean }) {
  return (
    <Typography.Text type={amountType(value)} {...definedOnly({ strong })} style={{ whiteSpace: 'nowrap' }}>
      {money(value, currency)}
    </Typography.Text>
  );
}
