import { useEffect, useRef } from 'react';
import type { Pausable } from '#src/lib/pausable.ts';
import { useHasMouse } from '#src/lib/useHasMouse.ts';
import { NOTICE } from '#src/notify/notice-place.ts';

const ENTERS = ['focusin', 'pointerenter'] as const;
const LEAVES = ['focusout', 'pointerleave'] as const;

function holdOpen(notice: Element, timer: Pausable) {
  const holds = new Set<string>();
  const enter = ({ type }: Event) => {
    holds.add(type);
    timer.pause();
  };
  const leave = ({ type }: Event) => {
    holds.delete(ENTERS[type === 'focusout' ? 0 : 1]);
    if (holds.size === 0) {
      timer.resume();
    }
  };
  for (const type of ENTERS) {
    notice.addEventListener(type, enter);
  }
  for (const type of LEAVES) {
    notice.addEventListener(type, leave);
  }
}

export function useNoticeButtons(timer: Pausable) {
  const place = useRef<HTMLDivElement>(null);
  const hasMouse = useHasMouse();
  useEffect(() => {
    const notice = place.current?.closest(NOTICE);
    if (notice) {
      holdOpen(notice, timer);
    }
    return timer.resume;
  }, [timer]);
  return { place, hasMouse };
}
