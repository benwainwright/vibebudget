import { useLayoutEffect, useRef } from 'react';
import { getPageOf } from './page-of.ts';
import { MAIN } from './main-id.ts';

const isPlaced = () => document.activeElement?.matches(`[role="dialog"] *, [role="dialog"], #${MAIN} *`) === true;

export function useTitleFocus(pathname: string) {
  const page = getPageOf(pathname);
  const last = useRef(page);
  useLayoutEffect(() => {
    if (last.current === page) {
      return;
    }
    last.current = page;
    if (isPlaced()) {
      return;
    }
    const title = document.querySelector<HTMLElement>('h1[tabindex]') ?? document.querySelector<HTMLElement>(`#${MAIN}`);
    title?.focus({ preventScroll: true });
  }, [page]);
}
