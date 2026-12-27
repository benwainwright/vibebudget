import type { FormProperties } from '#src/components/features/budget/CategoryEditor/types.ts';
import type { CategoryGroup } from '@budget/core';

import { NameForm } from '#src/components/features/budget/CategoryEditor/NameForm/NameForm.tsx';
import { DeleteWithMove } from '#src/components/features/budget/CategoryEditor/DeleteWithMove/DeleteWithMove.tsx';
import { PotField } from '#src/components/features/budget/CategoryEditor/PotField.tsx';
import { useGroupForm } from './useGroupForm.ts';

export interface GroupFormProperties extends FormProperties {
  readonly group: CategoryGroup;
  readonly isDeleting: boolean;
}

export function GroupForm({ group, isDeleting, data, edits, onClose }: GroupFormProperties) {
  const { name, setName, potId, setPotId, save, own, hidden } = useGroupForm({ group, data, edits });
  const hiddenNote = hidden > 0 ? ` That includes ${String(hidden)} hidden.` : '';
  return (
    <NameForm
      name={name}
      setName={setName}
      save="Save"
      also={[potId]}
      onSubmit={save}
      onClose={onClose}
      remove={
        <DeleteWithMove
          isAsking={isDeleting}
          label={`Delete ${group.name}`}
          warning={`Delete ${group.name} and its ${String(own.length)} categor${own.length === 1 ? 'y' : 'ies'}?${hiddenNote} This can’t be undone.`}
          exclude={(category) => category.groupId === group.id}
          {...data}
          onConfirm={(moveTo) => {
            onClose();
            edits.removeGroup.mutate({ id: group.id, moveTo });
          }}
        />
      }
    >
      <PotField name={group.name} value={potId} onChange={setPotId} />
    </NameForm>
  );
}
