import { Flex, Spin } from 'antd';
import { Muted } from '#src/components/Muted.tsx';

export function WorkingOut() {
  return (
    <Flex gap={8} align="center" role="status">
      <Spin size="small" />
      <Muted>Working out the forecast…</Muted>
    </Flex>
  );
}
