import { CategoryPicker } from '#src/components/domain/categories/CategoryPicker/CategoryPicker.tsx';
import { Field } from '#src/components/core/Field.tsx';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { CategoryList } from './CategoryList.tsx';
import type { CategorySelectProperties } from './types.ts';

export function CategorySelect(properties: CategorySelectProperties) {
  const { label, description, optional = false, error, ...choosing } = properties;
  return useIsAtLeast('sm') ? (
    <Field label={label} description={description} optional={optional} error={error}>
      {(control) => <CategoryList {...choosing} control={control} error={error} />}
    </Field>
  ) : (
    <CategoryPicker {...properties} />
  );
}
