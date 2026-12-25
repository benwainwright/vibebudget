import type { Forecast } from '@budget/core';
import { Amount } from '#src/components/Amount.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { formatDate, money } from '#src/lib/format.ts';

interface LowestNoteProperties {
  readonly lowest: Forecast['lowest'];
}

export function LowestNote({ lowest }: LowestNoteProperties) {
  return (
    <Muted small>
      At its lowest, on {formatDate(lowest.date)}, you’d have <Amount value={lowest.balance} />
      {lowest.setAside > 0 ? `, and ${money(lowest.setAside)} set aside for longer targets` : ''}.
    </Muted>
  );
}
