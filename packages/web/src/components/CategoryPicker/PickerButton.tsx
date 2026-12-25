import { hasText } from '@budget/core';
import { Muted } from '#src/components/Muted.tsx';
import { Amount } from '#src/components/Amount.tsx';
import { RightOutlined } from '@ant-design/icons';
import type { useCategoryPicker } from './useCategoryPicker.ts';
import type { CategoryPickerProperties } from './CategoryPicker.tsx';

type PickerButtonProperties = Readonly<
  Pick<ReturnType<typeof useCategoryPicker>, 'id' | 'setOpen' | 'chosen'> & Pick<CategoryPickerProperties, 'error'>
>;

export function PickerButton({ id, setOpen, chosen, error }: PickerButtonProperties) {
  return (
    <button
      type="button"
      className={`picker-button${hasText(error) ? ' picker-button-error' : ''}`}
      aria-labelledby={id}
      aria-haspopup="dialog"
      onClick={() => {
        setOpen(true);
      }}
    >
      <span style={{ flex: 1, textAlign: 'left' }}>
        {chosen ? chosen.name : <Muted>Choose a category</Muted>}
        {chosen && chosen.available !== null && (
          <Muted small>
            {' '}
            · <Amount value={chosen.available} /> left
          </Muted>
        )}
      </span>
      <RightOutlined aria-hidden />
    </button>
  );
}
