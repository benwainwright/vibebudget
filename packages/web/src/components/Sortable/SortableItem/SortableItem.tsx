import type { ReactNode, HTMLAttributes } from 'react';
import { useItem } from '../useSortableItem.ts';
import { HandleContext } from '../contexts.ts';

export function SortableItem({
  id,
  disabled,
  children,
  style,
  ...rest
}: { id: string; disabled?: boolean; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const { handle, ref, props } = useItem({ id, style, disabled });
  return (
    <HandleContext.Provider value={handle}>
      <div ref={ref} {...rest} {...props}>
        {children}
      </div>
    </HandleContext.Provider>
  );
}
