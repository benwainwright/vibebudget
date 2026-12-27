import { useEffect, useRef } from 'react';
import { useHasMouse } from '#src/lib/useHasMouse.ts';
import { useRowMenu, type RowMenuItem } from './useRowMenu.ts';

export function useRowContextMenu(items: readonly RowMenuItem[]) {
  const anchor = useRef<HTMLSpanElement>(null);
  const hasMouse = useHasMouse();
  const { menu, openMenu, ...rest } = useRowMenu();
  useEffect(() => {
    const row = anchor.current?.closest('tr, [role="listitem"]');
    if (!hasMouse || !(row instanceof HTMLElement)) {
      return undefined;
    }
    const openHere = (event: MouseEvent) => {
      event.preventDefault();
      openMenu([], { left: event.clientX, top: event.clientY });
    };
    row.addEventListener('contextmenu', openHere);
    return () => {
      row.removeEventListener('contextmenu', openHere);
    };
  }, [hasMouse, openMenu]);
  return { anchor, menu: menu && { ...menu, items }, ...rest };
}
