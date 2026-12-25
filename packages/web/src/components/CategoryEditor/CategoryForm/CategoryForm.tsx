import { CategoryFields } from './CategoryFields/CategoryFields.tsx';
import type { FormProperties } from '../types.ts';
import type { Category } from '@budget/core';

import { NameForm } from '../NameForm/NameForm.tsx';
import { DeleteWithMove } from '../DeleteWithMove/DeleteWithMove.tsx';

import { useCategoryForm } from './useCategoryForm.ts';

export interface CategoryFormProperties extends FormProperties {
  readonly category: Category;
}

export function CategoryForm({ category, data, edits, onClose }: CategoryFormProperties) {
  const { name, setName, groupId, setGroupId, potId, setPotId, hidden, setHidden, save, groups } = useCategoryForm({
    category,
    data,
    edits,
  });
  return (
    <NameForm
      name={name}
      submit="Save"
      onSubmit={save}
      onClose={onClose}
      remove={
        <DeleteWithMove
          label={`Delete ${category.name}`}
          warning={`Delete ${category.name}? To keep its history but take it off the budget, hide it instead.`}
          exclude={(candidate) => candidate.id === category.id}
          {...data}
          onConfirm={(moveTo) => {
            onClose();
            edits.removeCategory.mutate({ id: category.id, moveTo });
          }}
        />
      }
    >
      <CategoryFields
        name={name}
        setName={setName}
        groupId={groupId}
        groups={groups}
        setGroupId={setGroupId}
        potId={potId}
        setPotId={setPotId}
        hidden={hidden}
        setHidden={setHidden}
        category={category}
      />
    </NameForm>
  );
}
