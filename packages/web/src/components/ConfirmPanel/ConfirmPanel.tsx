import type { ReactNode } from 'react';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { Flex, Typography, Button } from 'antd';

export function ConfirmPanel({
  open,
  title,
  confirmText,
  cancelText,
  danger = false,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: ReactNode;
  confirmText: string;
  cancelText: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <SlideIn open={open} onClose={onClose} title={title} short>
      <Flex vertical gap={16}>
        {children && <Typography.Text>{children}</Typography.Text>}
        <Flex gap={8} justify="end">
          <Button onClick={onClose}>{cancelText}</Button>
          <Button
            type="primary"
            danger={danger}
            onClick={() => {
              onClose();
              onConfirm();
            }}
          >
            {confirmText}
          </Button>
        </Flex>
      </Flex>
    </SlideIn>
  );
}
