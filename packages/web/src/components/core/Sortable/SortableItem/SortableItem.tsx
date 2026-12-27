import type { ReactNode, HTMLAttributes } from 'react';

import { HandleContext } from '#src/components/core/Sortable/contexts.ts';
import { useSortableItem } from './useSortableItem.ts';

export interface SortableItemProperties extends HTMLAttributes<HTMLDivElement> {
  readonly id: string;
  readonly disabled?: boolean | undefined;
  readonly children: ReactNode;
}

export function SortableItem({
  id,
  disabled,
  children,
  style,
  ...rest
}: Readonly<SortableItemProperties>) {
  const { handle, ref, props } = useSortableItem({ id, disabled, style });
  return (
    <HandleContext.Provider value={handle}>
      <div ref={ref} {...rest} {...props}>
        {children}
      </div>
    </HandleContext.Provider>
  );
}
