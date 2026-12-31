import { useRef, useState } from 'react';
import { useHasMouse } from '#src/lib/useHasMouse.ts';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { Asked, MoreItem } from './more-item.ts';

export function useMoreMenu(items: readonly MoreItem[]) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const hasMouse = useHasMouse();
  const opener = useRef<HTMLButtonElement>(null);
  const runAfterReturning = (act: () => void) => () => {
    opener.current?.focus({ preventScroll: true });
    act();
  };
  const menuItems = items.map((item): RowMenuItem => {
    if ('ask' in item) {
      const { ask, ...shown } = item;
      return {
        ...shown,
        onClick: runAfterReturning(() => {
          setAsked(ask);
        }),
      };
    }
    const { onChoose, ...shown } = item;
    return { ...shown, onClick: runAfterReturning(onChoose) };
  });
  const stopAsking = () => {
    setAsked(null);
  };
  const closeBubble = (isOpen: boolean) => {
    setAsked((current) => (isOpen ? current : null));
  };
  return { opener, hasMouse, asked, stopAsking, closeBubble, menuItems };
}
