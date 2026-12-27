import { required } from '@budget/core';
import { useHasMouse } from '#src/lib/useHasMouse.ts';
import type { GroupToolsProperties } from './GroupTools.tsx';

export function useGroupTools({ savedGroup, onEdit }: Pick<GroupToolsProperties, 'savedGroup' | 'onEdit'>) {
  const hasMouse = useHasMouse();
  return {
    hasMouse,
    isDisabled: !savedGroup,
    add: () => {
      onEdit({ kind: 'new-category', group: required(savedGroup) });
    },
    edit: () => {
      onEdit({ kind: 'group', group: required(savedGroup) });
    },
    remove: () => {
      onEdit({ kind: 'group', group: required(savedGroup), isDeleting: true });
    },
  };
}
