import type { LowestTrend } from '@budget/core';
import { Flex } from 'antd';
import { Key } from '../Key.tsx';
import { ON_HAND, TREND } from '../chart-style.ts';
import { whole } from '../../../lib/format.ts';

const direction = ({ perMonth }: LowestTrend) => {
  if (perMonth === 0) {
    return 'flat';
  }
  return `${perMonth > 0 ? 'up' : 'down'} ${whole(Math.abs(perMonth))} a month`;
};

interface LowestKeysProperties {
  readonly trend: LowestTrend;
}

export function LowestKeys({ trend }: LowestKeysProperties) {
  return (
    <Flex gap={16} style={{ fontSize: 12 }}>
      <Key colour={ON_HAND}>Lowest</Key>
      <Key colour={TREND} shape="dashed">
        Trend, {direction(trend)}
      </Key>
    </Flex>
  );
}
