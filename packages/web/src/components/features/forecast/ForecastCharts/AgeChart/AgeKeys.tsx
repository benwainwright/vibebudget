import { Flex } from 'antd';
import { Key } from '#src/components/domain/charts/Chart/Key.tsx';
import { AGE } from '#src/components/domain/charts/Chart/chart-style.ts';
import { AVERAGED_DAYS } from './useAgeChart.ts';

export function AgeKeys() {
  return (
    <Flex gap={16} style={{ fontSize: '0.75rem' }}>
      <Key colour={AGE}>Average over {AVERAGED_DAYS} days</Key>
      <Key colour={AGE} shape="dot">
        Each day’s payments
      </Key>
    </Flex>
  );
}
