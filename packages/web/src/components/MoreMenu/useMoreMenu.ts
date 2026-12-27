import { useState } from 'react';
import type { RowMenuItem } from '#src/components/RowMenu/useRowMenu.ts';
import type { Asked, MoreItem } from './more-item.ts';

export function useMoreMenu(items: readonly MoreItem[]) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const menuItems = items.map((item): RowMenuItem => {
    if ('ask' in item) {
      const { ask, ...shown } = item;
      return {
        ...shown,
        onClick: () => {
          setAsked(ask);
        },
      };
    }
    const { onChoose, ...shown } = item;
    return { ...shown, onClick: onChoose };
  });
  const closeBubble = (isOpen: boolean) => {
    if (!isOpen) {
      setAsked(null);
    }
  };
  return { asked, setAsked, closeBubble, menuItems };
}
