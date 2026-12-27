import type { Forecast } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate, money } from '#src/lib/format.ts';

interface LowestNoteProperties {
  readonly lowest: Forecast['lowest'];
}

export function LowestNote({ lowest }: LowestNoteProperties) {
  return (
    <Muted small>
      At its lowest, on {formatDate(lowest.date)},{' '}
      {lowest.balance < 0
        ? `you’d be ${money(-lowest.balance)} short`
        : `you’d have ${money(lowest.balance)}`}
      {lowest.setAside > 0 ? `, and ${money(lowest.setAside)} set aside for longer targets` : ''}.
    </Muted>
  );
}
