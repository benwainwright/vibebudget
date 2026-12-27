import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { ConfirmPanelProperties } from './ConfirmPanel.tsx';

interface ConfirmButtonsProperties extends Pick<ConfirmPanelProperties, 'onClose' | 'onConfirm' | 'confirmText'> {
  readonly danger: boolean;
}

export function ConfirmButtons({ onClose, onConfirm, confirmText, danger }: ConfirmButtonsProperties) {
  return (
    <FormButtons
      save={confirmText}
      entered={[]}
      isDanger={danger}
      onCancel={onClose}
      onSave={() => {
        onClose();
        onConfirm();
      }}
    />
  );
}
