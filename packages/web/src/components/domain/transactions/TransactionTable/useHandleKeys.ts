import { requirePresent } from '@budget/core';
import { useState, type KeyboardEvent, type FocusEvent } from 'react';
import { buildTradeWidth, computeWidthOf } from './column-widths.ts';
import { buildMeasuredWidths } from './measured-widths.ts';
import type { ColumnHandleInput } from './useColumnHandle.ts';

const KEY_STEP = 10;

const KEY_STEPS = new Map([
  ['ArrowLeft', -KEY_STEP],
  ['ArrowRight', KEY_STEP],
]);

const KEY_MOVES = new Map([
  ['ArrowUp', -1],
  ['ArrowDown', 1],
]);

const SLIDERS = '[role="slider"]';

function goAlong(handle: HTMLElement, by: number) {
  const handles = [...requirePresent(handle.closest('tr')).querySelectorAll<HTMLElement>(SLIDERS)];
  const next = handles.indexOf(handle) + by;
  if (next >= 0) {
    handles.at(next)?.focus();
  }
}

export function useHandleKeys({ before, after, onDone }: Pick<ColumnHandleInput, 'before' | 'after' | 'onDone'>) {
  const [width, setWidth] = useState(computeWidthOf({}, before));
  return {
    width: Math.round(width),
    onFocus: (event: FocusEvent<HTMLElement>) => {
      setWidth(computeWidthOf(buildMeasuredWidths(event.currentTarget), before));
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const along = KEY_MOVES.get(event.key);
      if (along !== undefined) {
        event.preventDefault();
        goAlong(event.currentTarget, along);
        return;
      }
      const by = KEY_STEPS.get(event.key);
      if (by === undefined) {
        return;
      }
      event.preventDefault();
      const widths = buildTradeWidth({ widths: buildMeasuredWidths(event.currentTarget), before, after, by });
      setWidth(computeWidthOf(widths, before));
      onDone(widths);
    },
  };
}
