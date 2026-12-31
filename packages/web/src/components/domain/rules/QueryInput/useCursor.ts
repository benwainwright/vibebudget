import { requirePresent } from '@budget/core';
import { useLayoutEffect, useRef, useState } from 'react';

export function useCursor(start: number) {
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(start);
  const [moveTo, setMoveTo] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (moveTo === null || !input.current) {
      return;
    }
    input.current.setSelectionRange(moveTo, moveTo);
    setMoveTo(null);
  }, [moveTo]);

  const track = () => {
    const box = requirePresent(input.current);
    setCursor(requirePresent(box.selectionStart));
    requirePresent(mirror.current).scrollLeft = box.scrollLeft;
  };
  const moveCursor = (position: number) => {
    setCursor(position);
    setMoveTo(position);
  };
  return { input, mirror, cursor, setCursor, moveCursor, track };
}
