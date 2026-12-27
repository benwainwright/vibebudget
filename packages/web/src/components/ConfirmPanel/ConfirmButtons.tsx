import { Flex, Button } from 'antd';
import type { ConfirmPanelProperties } from './ConfirmPanel.tsx';

interface ConfirmButtonsProperties extends Pick<ConfirmPanelProperties, 'onClose' | 'onConfirm' | 'confirmText'> {
  readonly danger: boolean;
}

export function ConfirmButtons({ onClose, onConfirm, confirmText, danger }: ConfirmButtonsProperties) {
  return (
    <Flex gap={8} justify="end">
      <Button onClick={onClose}>Cancel</Button>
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
