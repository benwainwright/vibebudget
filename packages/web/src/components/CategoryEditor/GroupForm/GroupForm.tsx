import type { FormProperties } from '../types.ts';
import type { CategoryGroup } from '@budget/core';
import { useState } from 'react';
import { NameForm } from '../NameForm/NameForm.tsx';
import { DeleteWithMove } from '../DeleteWithMove/DeleteWithMove.tsx';
import { TextField } from '../../TextField/TextField.tsx';
import { PotField } from '../PotField/PotField.tsx';

export function GroupForm({ group, data, edits, onClose }: FormProperties & { group: CategoryGroup }) {
  const [name, setName] = useState(group.name);
  const [potId, setPotId] = useState(group.potId);
  const save = (newName: string) => {
    const changes = { ...(newName !== group.name && { name: newName }), ...(potId !== group.potId && { potId }) };
    if (Object.keys(changes).length > 0) edits.updateGroup.mutate({ id: group.id, ...changes });
  };
  const own = data.categories.filter((category) => category.groupId === group.id);
  const hidden = own.filter((category) => category.hidden).length;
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
