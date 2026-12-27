import { CategoryFields } from './CategoryFields.tsx';
import type { FormProperties } from '#src/components/features/budget/CategoryEditor/types.ts';
import type { Category } from '@budget/core';

import { NameForm } from '#src/components/features/budget/CategoryEditor/NameForm/NameForm.tsx';
import { DeleteWithMove } from '#src/components/features/budget/CategoryEditor/DeleteWithMove/DeleteWithMove.tsx';

import { useCategoryForm } from './useCategoryForm.ts';

export interface CategoryFormProperties extends FormProperties {
  readonly category: Category;
  readonly isDeleting: boolean;
}

export function CategoryForm({ category, isDeleting, data, edits, onClose }: CategoryFormProperties) {
  const { save, ...fields } = useCategoryForm({ category, data, edits });
  const remove = (moveTo: string | null) => {
    onClose();
    edits.removeCategory.mutate({ id: category.id, moveTo });
  };
  return (
    <NameForm
      name={fields.name}
      setName={fields.setName}
      save="Save"
      also={[fields.groupId, fields.potId, fields.hidden]}
      onSubmit={save}
      onClose={onClose}
      remove={
        <DeleteWithMove
          isAsking={isDeleting}
          label={`Delete ${category.name}`}
          warning={`Delete ${category.name}? To keep its history but take it off the budget, hide it instead. This can’t be undone.`}
          exclude={(candidate) => candidate.id === category.id}
          {...data}
          onConfirm={remove}
        />
      }
    >
      <CategoryFields fields={fields} category={category} />
    </NameForm>
  );
}
