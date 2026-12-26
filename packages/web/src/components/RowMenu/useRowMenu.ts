import { useState, type ReactNode } from 'react';

export interface MenuPlace {
  readonly left: number;
  readonly top: number;
}

export interface RowMenuItem {
  readonly key: string;
  readonly icon: ReactNode;
  readonly label: string;
  readonly danger?: boolean;
  readonly onClick: () => void;
}

interface OpenMenu {
  readonly items: readonly RowMenuItem[];
  readonly place: MenuPlace;
  readonly opener: Element | null;
}

const returnFocusTo = (opener: Element | null) => {
  if (opener instanceof HTMLElement) {
    opener.focus();
  }
};

export function useRowMenu() {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  return {
    menu,
    openMenu: (items: readonly RowMenuItem[], place: MenuPlace) => {
      setMenu({ items, place, opener: document.activeElement });
    },
    closeMenu: () => {
      returnFocusTo(menu?.opener ?? null);
      setMenu(null);
    },
  };
}
