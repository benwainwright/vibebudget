import { CategoryPanel } from '#src/components/domain/categories/CategorySheet/CategoryPanel.tsx';
import type { CategorySelectProperties } from '#src/components/domain/categories/CategorySelect/types.ts';
import { ChosenCategory } from './ChosenCategory.tsx';
import { Field } from '#src/components/core/Field.tsx';
import { PickerButton } from './PickerButton.tsx';
import { useCategoryPicker } from './useCategoryPicker.ts';

export function CategoryPicker({ label, description, optional = false, error, ...choosing }: CategorySelectProperties) {
  const { isOpen, open, close, chosen, change, split } = useCategoryPicker(choosing);
  return (
    <>
      <Field label={label} description={description} optional={optional} error={error}>
        {(control) => (
          <PickerButton control={control} onOpen={open} error={error}>
            <ChosenCategory chosen={chosen} />
          </PickerButton>
        )}
      </Field>
      <CategoryPanel {...choosing} label={label} open={isOpen} onClose={close} onChange={change} onSplit={split} />
    </>
  );
}
