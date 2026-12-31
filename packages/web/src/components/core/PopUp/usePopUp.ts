import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { listFocusableIn, isFocusLost } from '#src/lib/focusable.ts';

interface PopUpInput {
  readonly isOpen: boolean;
  readonly close: () => void;
  readonly opener: RefObject<HTMLElement | null>;
}

const isIn = (panel: HTMLElement | null) => panel?.contains(document.activeElement) ?? false;

const isAtEdge = (panel: HTMLElement, isBackwards: boolean) => {
  const stops = [panel, ...listFocusableIn(panel)];
  return stops.findIndex((stop) => stop.matches(':focus')) === (isBackwards ? 0 : stops.length - 1);
};

export function usePopUp({ isOpen, close, opener }: PopUpInput) {
  const panel = useRef<HTMLDivElement>(null);
  const last = useRef(isOpen);
  useEffect(() => {
    const isClosing = last.current && !isOpen;
    last.current = isOpen;
    if (isClosing && (isFocusLost() || isIn(panel.current))) {
      opener.current?.focus({ preventScroll: true });
    }
  }, [isOpen, opener]);
  return {
    enter: (isShown: boolean) => {
      if (isShown && !isIn(panel.current)) {
        panel.current?.focus({ preventScroll: true });
      }
    },
    panel,
    leaveAtEdge: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Tab' || !isAtEdge(event.currentTarget, event.shiftKey)) {
        return;
      }
      if (event.shiftKey) {
        event.preventDefault();
      }
      opener.current?.focus({ preventScroll: true });
      close();
    },
  };
}
