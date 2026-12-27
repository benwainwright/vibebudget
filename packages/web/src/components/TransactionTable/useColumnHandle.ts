import type { TransactionColumn } from '@budget/core';
import { useState, type PointerEvent } from 'react';
import { tradeWidth, type ColumnWidths } from './column-widths.ts';
import { measuredWidths } from './measured-widths.ts';
import { useHandleKeys } from './useHandleKeys.ts';

export interface ColumnHandleInput {
  readonly before: TransactionColumn;
  readonly after: TransactionColumn;
  readonly onDrag: (widths: ColumnWidths) => void;
  readonly onDone: (widths: ColumnWidths) => void;
}

interface DragStart {
  readonly left: number;
  readonly widths: ColumnWidths;
}

export function useColumnHandle({ before, after, onDrag, onDone }: ColumnHandleInput) {
  const [start, setStart] = useState<DragStart | null>(null);
  const keys = useHandleKeys({ before, after, onDone });
  const report = (tell: (widths: ColumnWidths) => void, { clientX }: PointerEvent) => {
    if (start) {
      tell(tradeWidth({ widths: start.widths, before, after, by: clientX - start.left }));
    }
  };
  return {
    ...keys,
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
  };
}
