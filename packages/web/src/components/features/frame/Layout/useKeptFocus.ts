import { useEffect } from 'react';
import { isFocusLost } from '#src/lib/focusable.ts';
import { NOTICE } from '#src/notify/notice-place.ts';
import { nextFocus } from './next-focus.ts';

const focused = () => {
  const element = document.activeElement;
  return element instanceof HTMLElement && !isFocusLost()
    ? { element, isRinged: element.matches(':focus-visible') }
    : null;
};

const isInNotice = (target: EventTarget | null) =>
  target instanceof Element && target.closest(NOTICE) !== null;

function watchFocus() {
  let last = focused();
  let beforeNotice: EventTarget | null = null;
  const remember = () => {
    last = focused();
  };
  const arrive = ({ target, relatedTarget }: FocusEvent) => {
    if (!isInNotice(relatedTarget)) {
      beforeNotice = isInNotice(target) ? relatedTarget : null;
    }
    remember();
  };
  const comingFrom = (element: HTMLElement) =>
    beforeNotice instanceof HTMLElement && beforeNotice.isConnected && isInNotice(element)
      ? beforeNotice
      : null;
  const keep = (records: readonly MutationRecord[]) => {
    if (last === null || !isFocusLost()) {
      return;
    }
    const next = comingFrom(last.element) ?? nextFocus(last, records);
    next?.focus({ preventScroll: true });
  };
  return { remember, arrive, keep };
}

export function useKeptFocus() {
  useEffect(() => {
    const { remember, arrive, keep } = watchFocus();
    const watcher = new MutationObserver(keep);
    watcher.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('focusin', arrive);
    document.addEventListener('pointerup', remember);
    return () => {
      watcher.disconnect();
      document.removeEventListener('focusin', arrive);
      document.removeEventListener('pointerup', remember);
    };
  }, []);
}
