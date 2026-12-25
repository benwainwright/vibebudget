import { hasContent } from '#src/lib/has-content.ts';
import { ConfirmButtons } from './ConfirmButtons.tsx';
import type { ReactNode } from 'react';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { Flex, Typography } from 'antd';

export interface ConfirmPanelProperties {
  readonly open: boolean;
  readonly title: ReactNode;
  readonly confirmText: string;
  readonly cancelText: string;
  readonly danger?: boolean;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function ConfirmPanel({
  open,
  title,
  confirmText,
  cancelText,
  danger = false,
  onConfirm,
  onClose,
  children,
}: ConfirmPanelProperties) {
  return (
    <SlideIn open={open} onClose={onClose} title={title} short>
      <Flex vertical gap={16}>
        {hasContent(children) && <Typography.Text>{children}</Typography.Text>}
        <ConfirmButtons onClose={onClose} cancelText={cancelText} onConfirm={onConfirm} confirmText={confirmText} danger={danger} />
      </Flex>
    </SlideIn>
  );
}
