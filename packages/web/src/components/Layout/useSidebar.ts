import { type KeyboardEvent, useEffect, useRef } from 'react';

interface SidebarInput {
  readonly isShut: boolean;
  readonly isOverPage: boolean;
  readonly close: () => void;
}

export function useSidebar({ isShut, isOverPage, close }: SidebarInput) {
  const menu = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const isOpenOver = isOverPage && !isShut;
  useEffect(() => {
    if (!isOpenOver) {
      return;
    }
    opener.current = document.activeElement;
    menu.current?.focus({ preventScroll: true });
  }, [isOpenOver]);
  return {
    menu,
    closeOnEscape: ({ key }: KeyboardEvent) => {
      if (!isOpenOver || key !== 'Escape') {
        return;
      }
      close();
      if (opener.current instanceof HTMLElement) {
        opener.current.focus({ preventScroll: true });
      }
    },
  };
}
