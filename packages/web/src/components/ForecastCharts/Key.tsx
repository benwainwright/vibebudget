import { valueFor } from '@budget/core';
import { Flex } from 'antd';
import type { ReactNode } from 'react';

interface KeyProperties {
  readonly colour: string;
  readonly shape?: 'line' | 'dot' | 'dashed';
  readonly children: ReactNode;
}

const MARKS = {
  line: { width: 12, height: 3, borderRadius: 3, opacity: 1, flex: 'none' },
  dot: { width: 5, height: 5, borderRadius: 3, opacity: 0.5, flex: 'none' },
  dashed: { width: 14, borderTopWidth: 2, borderTopStyle: 'dashed', flex: 'none' },
} as const;

export function Key({ colour, shape = 'line', children }: KeyProperties) {
  const tint = shape === 'dashed' ? { borderTopColor: colour } : { background: colour };
  return (
    <Flex align="center" gap={6}>
      <span aria-hidden style={{ ...valueFor(MARKS, shape), ...tint }} />
      <span>{children}</span>
    </Flex>
  );
}
