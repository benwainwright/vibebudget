import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { Button } from 'antd';
import type { ReactNode } from 'react';
import { hasContent } from '#src/lib/has-content.ts';
import { CancelButton } from './CancelButton.tsx';
import styles from './FormButtons.module.css';

interface FormButtonsProperties {
  readonly save: string;
  readonly entered: readonly unknown[];
  readonly onCancel: () => void;
  readonly onSave?: () => void;
  readonly isDisabled?: boolean;
  readonly isSaving?: boolean;
  readonly isDanger?: boolean;
  readonly needsConnection?: boolean;
  readonly extra?: ReactNode;
}

export function FormButtons({
  save,
  entered,
  onCancel,
  onSave,
  isDisabled = false,
  isSaving = false,
  isDanger = false,
  needsConnection = false,
  extra,
}: FormButtonsProperties) {
  const Save = needsConnection ? ConnectedButton : Button;
  return (
    <div className={styles['buttons']}>
      {hasContent(extra) && <div className={styles['extra']}>{extra}</div>}
      <CancelButton entered={entered} onCancel={onCancel} />
      <Save
        type="primary"
        htmlType={onSave ? 'button' : 'submit'}
        danger={isDanger}
        disabled={isDisabled}
        loading={isSaving}
        className={String(styles['save'])}
        onClick={onSave}
      >
        {save}
      </Save>
    </div>
  );
}
