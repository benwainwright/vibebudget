import { Flex } from 'antd';
import { Key } from '../../Key/Key.tsx';
import { AGE } from '../../chart-style.ts';
import { AVERAGED_DAYS } from '../AgeChart.tsx';

export function AgeKeys() {
  return (
    <Flex gap={16} style={{ fontSize: 12 }}>
      <Key colour={AGE}>Average over {AVERAGED_DAYS} days</Key>
      <Key colour={AGE} dot>
        Each day’s payments
      </Key>
    </Flex>
  );
}
