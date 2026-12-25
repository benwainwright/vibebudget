import type { FormProperties } from '../types.ts';
import type { CategoryGroup } from '@budget/core';

import { NameForm } from '../NameForm/NameForm.tsx';
import { DeleteWithMove } from '../DeleteWithMove/DeleteWithMove.tsx';
import { TextField } from '../../TextField/TextField.tsx';
import { PotField } from '../PotField/PotField.tsx';
import { useGroupForm } from './useGroupForm.ts';

export interface GroupFormProperties extends FormProperties {
  readonly group: CategoryGroup;
}

export function GroupForm({ group, data, edits, onClose }: GroupFormProperties) {
  const { name, setName, potId, setPotId, save, own, hidden } = useGroupForm({ group, data, edits });
  return (
    <NameForm
      name={name}
      submit="Save"
      onSubmit={save}
      onClose={onClose}
      remove={
        <DeleteWithMove
          label={`Delete ${group.name}`}
          warning={`Delete ${group.name} and its ${String(own.length)} categor${own.length === 1 ? 'y' : 'ies'}?${hidden > 0 ? ` That includes ${String(hidden)} hidden.` : ''}`}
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
