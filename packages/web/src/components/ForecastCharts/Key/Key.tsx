import type { ReactNode } from 'react';
import { Flex } from 'antd';

export const Key = ({
  colour,
  dot = false,
  dashed = false,
  children,
}: {
  colour: string;
  dot?: boolean;
  dashed?: boolean;
  children: ReactNode;
}) => (
  <Flex align="center" gap={6}>
    <span
      aria-hidden
      style={
        dashed
          ? { width: 14, borderTop: `2px dashed ${colour}`, flex: 'none' }
          : { width: dot ? 5 : 12, height: dot ? 5 : 3, borderRadius: 3, background: colour, opacity: dot ? 0.5 : 1, flex: 'none' }
      }
    />
    <span>{children}</span>
  </Flex>
);
