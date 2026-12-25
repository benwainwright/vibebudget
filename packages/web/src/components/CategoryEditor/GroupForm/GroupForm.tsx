import type { FormProperties } from '#src/components/CategoryEditor/types.ts';
import type { CategoryGroup } from '@budget/core';

import { NameForm } from '#src/components/CategoryEditor/NameForm.tsx';
import { DeleteWithMove } from '#src/components/CategoryEditor/DeleteWithMove/DeleteWithMove.tsx';
import { TextField } from '#src/components/TextField.tsx';
import { PotField } from '#src/components/CategoryEditor/PotField.tsx';
import { useGroupForm } from './useGroupForm.ts';

export interface GroupFormProperties extends FormProperties {
  readonly group: CategoryGroup;
}

export function GroupForm({ group, data, edits, onClose }: GroupFormProperties) {
  const { name, setName, potId, setPotId, save, own, hidden } = useGroupForm({ group, data, edits });
  const hiddenNote = hidden > 0 ? ` That includes ${String(hidden)} hidden.` : '';
  return (
    <NameForm
      name={name}
      submit="Save"
      onSubmit={save}
      onClose={onClose}
      remove={
        <DeleteWithMove
          label={`Delete ${group.name}`}
          warning={`Delete ${group.name} and its ${String(own.length)} categor${own.length === 1 ? 'y' : 'ies'}?${hiddenNote}`}
          exclude={(category) => category.groupId === group.id}
          {...data}
          onConfirm={(moveTo) => {
            onClose();
            edits.removeGroup.mutate({ id: group.id, moveTo });
          }}
        />
      }
    >
      <TextField label="Name" value={name} onChange={setName} />
      <PotField name={group.name} value={potId} onChange={setPotId} />
    </NameForm>
  );
}
