import { Flex } from 'antd';
import { Key } from '#src/components/domain/charts/Chart/Key.tsx';
import { ON_HAND, SET_ASIDE } from '#src/components/domain/charts/Chart/chart-style.ts';

export function BalanceKeys() {
  return (
    <Flex gap={16} style={{ fontSize: '0.75rem' }}>
      <Key colour={ON_HAND}>On hand</Key>
      <Key colour={SET_ASIDE}>Set aside</Key>
    </Flex>
  );
}
