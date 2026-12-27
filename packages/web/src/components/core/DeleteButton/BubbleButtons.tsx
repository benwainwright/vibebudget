import { Button } from 'antd';
import type { ConfirmBubbleProperties } from './ConfirmBubble.tsx';
import styles from './BubbleButtons.module.css';

type BubbleButtonsProperties = Pick<
  ConfirmBubbleProperties,
  'confirmText' | 'cancelText' | 'onConfirm' | 'onClose'
>;

export function BubbleButtons({
  confirmText = 'Delete',
  cancelText = 'Cancel',
  onConfirm,
  onClose,
}: BubbleButtonsProperties) {
  return (
    <div className={styles['buttons']}>
      <Button size="small" onClick={onClose}>
        {cancelText}
      </Button>
      <Button
        size="small"
        danger
        type="primary"
        onClick={() => {
          onClose();
          onConfirm();
        }}
      >
        {confirmText}
      </Button>
    </div>
  );
}
