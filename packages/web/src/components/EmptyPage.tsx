import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { Muted } from './Muted.tsx';

interface EmptyPageProperties {
  readonly children: ReactNode;
  readonly action?: ReactNode;
}

export function EmptyPage({ children, action }: EmptyPageProperties) {
  return (
    <Flex vertical align="center" gap={12} style={{ padding: '16px 0', textAlign: 'center' }}>
      <Muted>{children}</Muted>
      {action}
    </Flex>
  );
}
