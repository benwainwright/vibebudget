import type { FormProperties } from '../types.ts';
import type { Category } from '@budget/core';
import { useState } from 'react';
import { moveAmongShown } from '../../../budget/move-among-shown.ts';
import { sorted } from '../../../budget/arrange-budget.ts';
import { isUnsaved } from '../../../cache/temporary-id.ts';
import { NameForm } from '../NameForm/NameForm.tsx';
import { DeleteWithMove } from '../DeleteWithMove/DeleteWithMove.tsx';
import { TextField } from '../../TextField/TextField.tsx';
import { SelectField } from '../../SelectField/SelectField.tsx';
import { PotField } from '../PotField/PotField.tsx';
import { SwitchField } from '../../SwitchField/SwitchField.tsx';

export function CategoryForm({ category, data, edits, onClose }: FormProperties & { category: Category }) {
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
    if (Object.keys(changes).length > 0) edits.updateCategory.mutate({ id: category.id, ...changes });
    if (groupId !== category.groupId) {
      edits.moveCategory.mutate(moveAmongShown({ categoriesData: data, id: category.id, shown: [{ id: groupId, items: [category.id] }] }));
    }
  };
  const groups = sorted(data.groups).filter((group) => !isUnsaved(group.id));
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
      <TextField label="Name" value={name} onChange={setName} />
      <SelectField
        label="Group"
        value={groupId}
        options={groups.map((group) => ({ value: group.id, label: group.name }))}
        onChange={(next) => {
          setGroupId(next as string);
        }}
      />
      <PotField name={category.name} value={potId} groupPotId={groups.find((group) => group.id === groupId)?.potId} onChange={setPotId} />
      <SwitchField
        label="Hide from the budget"
        description="It keeps its money and history. Get it back from “Hidden categories” under the budget."
        checked={hidden}
        onChange={setHidden}
      />
    </NameForm>
  );
}
