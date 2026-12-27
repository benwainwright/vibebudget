import type { Minor } from '@budget/core';
import { Typography } from 'antd';
import { money } from '#src/lib/format.ts';
import { leftTone } from '#src/lib/left-tone.ts';

interface LeftAmountProperties {
  readonly available: Minor;
  readonly needs: Minor;
}

export function LeftAmount({ available, needs }: LeftAmountProperties) {
  return (
    <Typography.Text type={leftTone(available, needs)} style={{ whiteSpace: 'nowrap' }}>
      {money(available)}
    </Typography.Text>
  );
}
