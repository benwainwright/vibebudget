import type { Transaction } from '@budget/core';
import { useState } from 'react';

export interface MenuPlace {
  readonly left: number;
  readonly top: number;
}

interface OpenMenu {
  readonly transaction: Transaction;
  readonly place: MenuPlace;
  readonly opener: Element | null;
}

const returnFocusTo = (opener: Element | null) => {
  if (opener instanceof HTMLElement) {
    opener.focus();
  }
};

export function useTransactionMenu() {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  return {
    menu,
    openMenu: (transaction: Transaction, place: MenuPlace) => {
      setMenu({ transaction, place, opener: document.activeElement });
    },
    closeMenu: () => {
      returnFocusTo(menu?.opener ?? null);
      setMenu(null);
    },
  };
}
