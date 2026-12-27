import { useState } from 'react';
import { type GroupFormProperties } from './GroupForm.tsx';

export function useGroupForm({
  group,
  data,
  edits,
}: Pick<GroupFormProperties, 'group' | 'data' | 'edits'>) {
  const [name, setName] = useState(group.name);
  const [potId, setPotId] = useState(group.potId);
  const save = (newName: string) => {
    const changes = {
      ...(newName !== group.name && { name: newName }),
      ...(potId !== group.potId && { potId }),
    };
    if (Object.keys(changes).length > 0) {
      edits.updateGroup.mutate({ id: group.id, ...changes });
    }
  };
  const own = data.categories.filter((category) => category.groupId === group.id);
  const hidden = own.filter((category) => category.hidden).length;
  return { name, setName, potId, setPotId, save, own, hidden };
}
