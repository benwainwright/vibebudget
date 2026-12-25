import { Flex, Button } from 'antd';
import type { ConfirmPanelProperties } from '../ConfirmPanel.tsx';

interface ConfirmButtonsProperties extends Pick<ConfirmPanelProperties, 'onClose' | 'cancelText' | 'onConfirm' | 'confirmText'> {
  readonly danger: boolean;
}

export function ConfirmButtons({ onClose, cancelText, onConfirm, confirmText, danger }: ConfirmButtonsProperties) {
  return (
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
  );
}
