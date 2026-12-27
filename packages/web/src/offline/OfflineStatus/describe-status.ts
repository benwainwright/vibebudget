import type { KeptChange } from '@budget/core';
import { counted } from '#src/lib/counted.ts';
import { timeOrDay } from '#src/lib/format.ts';
import { isWaiting } from '#src/offline/kept-changes.ts';

interface Status {
  readonly isOnline: boolean;
  readonly isSending: boolean;
  readonly kept: readonly KeptChange[];
  readonly figuresFrom: number | null;
}

interface Described {
  readonly title: string;
  readonly detail: string;
}

export function describeStatus({
  isOnline,
  isSending,
  kept,
  figuresFrom,
}: Status): Described | null {
  const waiting = kept.filter((change) => isWaiting(change)).length;
  if (isOnline) {
    return kept.length === 0
      ? null
      : { title: `${counted(kept.length, 'change')} not saved`, detail: 'See what to do' };
  }
  if (isSending) {
    return { title: 'Back online', detail: `Saving ${counted(waiting, 'change')}` };
  }
  return {
    title: kept.length === 0 ? 'Offline' : `Offline · ${String(kept.length)} to save`,
    detail:
      figuresFrom === null ? 'Waiting for a connection' : `Figures from ${timeOrDay(figuresFrom)}`,
  };
}
