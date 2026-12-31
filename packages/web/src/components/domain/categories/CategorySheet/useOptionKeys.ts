import { isAnyOf, requirePresent, getValue } from '@budget/core';
import { useEffect, useRef, useState } from 'react';
import type { Choice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';

const KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End'] as const;

type Key = (typeof KEYS)[number];

const isTyping = () => document.activeElement instanceof HTMLInputElement;

function computeReachedBy(key: Key, { at, last }: { at: number; last: number }) {
  const ends = { ArrowDown: Math.min(at + 1, last), ArrowUp: at - 1, Home: 0, End: last };
  return getValue(ends, key);
}

export function useOptionKeys(shown: readonly Choice[], chosen: string | null) {
  const sheet = useRef<HTMLDivElement>(null);
  const [reached, setReached] = useState<string | null>(null);
  useEffect(() => {
    const within = requirePresent(sheet.current);
    const onKey = (event: KeyboardEvent) => {
      const options = [...within.querySelectorAll<HTMLElement>('[role="option"]')];
      if (!isAnyOf(KEYS, event.key) || options.length === 0 || (isTyping() && event.key !== 'ArrowDown')) {
        return;
      }
      event.preventDefault();
      const focusable: readonly (Element | null)[] = options;
      const at = focusable.indexOf(document.activeElement);
      const next = computeReachedBy(event.key, { at, last: options.length - 1 });
      (next < 0 ? within.querySelector('input') : options.at(next))?.focus();
    };
    within.addEventListener('keydown', onKey);
    return () => {
      within.removeEventListener('keydown', onKey);
    };
  }, []);
  const stop = [reached, chosen].find((id) => shown.some((choice) => choice.id === id)) ?? shown[0]?.id;
  return { sheet, stop, onReach: setReached };
}
