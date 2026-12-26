import type { TransactionColumn } from '@budget/core';
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { tradeWidth, type ColumnWidths } from './column-widths.ts';
import { measuredWidths } from './measured-widths.ts';

export interface ColumnHandleInput {
  readonly before: TransactionColumn;
  readonly after: TransactionColumn;
  readonly onDrag: (widths: ColumnWidths) => void;
  readonly onDone: (widths: ColumnWidths) => void;
}

const KEY_STEP = 10;

const KEY_STEPS = new Map([
  ['ArrowLeft', -KEY_STEP],
  ['ArrowRight', KEY_STEP],
]);

interface DragStart {
  readonly left: number;
  readonly widths: ColumnWidths;
}

export function useColumnHandle({ before, after, onDrag, onDone }: ColumnHandleInput) {
  const [start, setStart] = useState<DragStart | null>(null);
  const report = (tell: (widths: ColumnWidths) => void, { clientX }: PointerEvent) => {
    if (start) {
      tell(tradeWidth({ widths: start.widths, before, after, by: clientX - start.left }));
    }
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      setStart({ left: event.clientX, widths: measuredWidths(event.currentTarget) });
    },
    onPointerMove: (event: PointerEvent) => {
      report(onDrag, event);
    },
    onPointerUp: (event: PointerEvent) => {
      report(onDone, event);
      setStart(null);
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const by = KEY_STEPS.get(event.key);
      if (by === undefined) {
        return;
      }
      event.preventDefault();
      onDone(tradeWidth({ widths: measuredWidths(event.currentTarget), before, after, by }));
    },
  };
}
