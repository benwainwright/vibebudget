import { clsx } from 'clsx';
import { hasText } from '@budget/core';
import type { ReactNode } from 'react';
import { RightOutlined } from '@ant-design/icons';
import { type FieldControl, buildNamedWithContent } from '#src/components/core/field-control.ts';

interface PickerButtonProperties {
  readonly control: FieldControl;
  readonly error?: string | undefined;
  readonly onOpen: () => void;
  readonly children: ReactNode;
}

export function PickerButton({ control, error, onOpen, children }: PickerButtonProperties) {
  return (
    <button
      type="button"
      {...buildNamedWithContent(control)}
      className={clsx('picker-button', hasText(error) && 'picker-button-error')}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span style={{ flex: 1, textAlign: 'left' }}>{children}</span>
      <RightOutlined aria-hidden />
    </button>
  );
}
