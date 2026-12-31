import { Flex } from 'antd';
import { ON_HAND, SET_ASIDE } from '#src/components/domain/charts/Chart/chart-style.ts';
import { Key } from '#src/components/domain/charts/Chart/Key.tsx';

export function FlowKeys() {
  return (
    <Flex gap={16} style={{ fontSize: '0.75rem' }}>
      <Key colour={ON_HAND}>In</Key>
      <Key colour={SET_ASIDE}>Out</Key>
    </Flex>
  );
}
