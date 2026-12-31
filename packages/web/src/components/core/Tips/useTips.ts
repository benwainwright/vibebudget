import { useEffect, useState } from 'react';

const TIP = '[data-tip]';
const BUBBLE = '[role="tooltip"][data-bubble]';
const WAIT_MS = 400;

export interface ShownTip {
  readonly text: string;
  readonly place: DOMRect;
}

const findTipAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(TIP) : null);

const isOnBubble = (target: EventTarget | null) => target instanceof Element && target.closest(BUBBLE) !== null;

type Show = (tip: ShownTip | null) => void;

function buildTipTimer(show: Show) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
  };
  const runAfter = (ms: number, element: HTMLElement | null) => {
    stop();
    timer = setTimeout(() => {
      const text = element?.isConnected === true ? element.dataset['tip'] : undefined;
      show(element && text !== undefined ? { text, place: element.getBoundingClientRect() } : null);
    }, ms);
  };
  const hide = () => {
    stop();
    show(null);
  };
  return { after: runAfter, hide, stop };
}

function watchTips(show: Show) {
  const { after, hide, stop } = buildTipTimer(show);
  return {
    pointerover: ({ target, pointerType }: PointerEvent) => {
      if (pointerType === 'mouse' && !isOnBubble(target)) {
        after(WAIT_MS, findTipAt(target));
      }
    },
    focusin: ({ target }: FocusEvent) => {
      const element = findTipAt(target);
      after(0, element?.matches(':focus-visible') === true ? element : null);
    },
    pointerdown: hide,
    scroll: hide,
    keydown: ({ key }: KeyboardEvent) => {
      if (key === 'Escape') {
        hide();
      }
    },
    stop,
  };
}

export function useTips() {
  const [shown, setShown] = useState<ShownTip | null>(null);
  useEffect(() => {
    const { stop, ...listeners } = watchTips(setShown);
    const ending = new AbortController();
    const options = { capture: true, passive: true, signal: ending.signal };
    document.addEventListener('pointerover', listeners.pointerover, options);
    document.addEventListener('pointerdown', listeners.pointerdown, options);
    document.addEventListener('focusin', listeners.focusin, options);
    document.addEventListener('scroll', listeners.scroll, options);
    document.addEventListener('keydown', listeners.keydown, options);
    return () => {
      stop();
      ending.abort();
    };
  }, []);
  return { shown };
}
