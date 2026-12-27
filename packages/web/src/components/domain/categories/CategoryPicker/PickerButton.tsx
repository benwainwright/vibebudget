import { clsx } from 'clsx';
import { hasText } from '@budget/core';
import { RightOutlined } from '@ant-design/icons';
import type { Choice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { type FieldControl, namedWithContent } from '#src/components/core/field-control.ts';
import { LeftAmount } from '#src/components/domain/money/LeftAmount.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

interface PickerButtonProperties {
  readonly control: FieldControl;
  readonly chosen: Choice | undefined;
  readonly error: string | undefined;
  readonly onOpen: () => void;
}

export function PickerButton({ control, chosen, error, onOpen }: PickerButtonProperties) {
  return (
    <button
      type="button"
      {...namedWithContent(control)}
      className={clsx('picker-button', hasText(error) && 'picker-button-error')}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span style={{ flex: 1, textAlign: 'left' }}>
        {chosen ? chosen.name : <Muted>Choose category</Muted>}
        {chosen && chosen.available !== null && (
          <Muted small>
            {' '}
            · <LeftAmount available={chosen.available} needs={chosen.needs} /> left
          </Muted>
        )}
      </span>
      <RightOutlined aria-hidden />
    </button>
  );
}
