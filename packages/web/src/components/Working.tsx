import { Flex, Spin } from 'antd';
import type { ReactNode } from 'react';
import { Muted } from './Muted.tsx';

interface WorkingProperties {
  readonly children: ReactNode;
}

export function Working({ children }: WorkingProperties) {
  return (
    <Flex gap={8} align="center" role="status">
      <Spin size="small" />
      <Muted>{children}</Muted>
    </Flex>
  );
}
