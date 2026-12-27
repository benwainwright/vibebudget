import { Flex, Typography } from 'antd';
import type { ReactNode } from 'react';
import { BubbleButtons } from './BubbleButtons.tsx';

export interface ConfirmBubbleProperties {
  readonly warning: ReactNode;
  readonly confirmText?: string;
  readonly cancelText?: string;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
  readonly children?: ReactNode;
}

export function ConfirmBubble({ warning, children, ...buttons }: ConfirmBubbleProperties) {
  return (
    <Flex vertical gap={8} style={{ maxWidth: 280 }}>
      <Typography.Text>{warning}</Typography.Text>
      {children}
      <BubbleButtons {...buttons} />
    </Flex>
  );
}
