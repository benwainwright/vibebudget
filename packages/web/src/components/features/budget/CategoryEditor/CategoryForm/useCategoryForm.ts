import { useState } from 'react';
import { moveAmongShown } from '#src/budget/move-among-shown.ts';
import { sorted } from '#src/budget/arrange-budget.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { type CategoryFormProperties } from './CategoryForm.tsx';

export function useCategoryForm({
  category,
  data,
  edits,
}: Pick<CategoryFormProperties, 'category' | 'data' | 'edits'>) {
  const [name, setName] = useState(category.name);
  const [groupId, setGroupId] = useState(category.groupId);
  const [potId, setPotId] = useState(category.potId);
  const [hidden, setHidden] = useState(category.hidden);
  const save = (newName: string) => {
    const changes = {
      ...(newName !== category.name && { name: newName }),
      ...(potId !== category.potId && { potId }),
      ...(hidden !== category.hidden && { hidden }),
    };
    if (Object.keys(changes).length > 0) {
      edits.updateCategory.mutate({ id: category.id, ...changes });
    }
    if (groupId !== category.groupId) {
      edits.moveCategory.mutate(
        moveAmongShown({
          categoriesData: data,
          id: category.id,
          shown: [{ id: groupId, items: [category.id] }],
        }),
      );
    }
  };
  const groups = sorted(data.groups).filter((group) => !isUnsaved(group.id));
  return { name, setName, groupId, setGroupId, potId, setPotId, hidden, setHidden, save, groups };
}
