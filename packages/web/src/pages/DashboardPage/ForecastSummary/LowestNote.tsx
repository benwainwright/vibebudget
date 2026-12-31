import type { Forecast } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';

interface LowestNoteProperties {
  readonly lowest: Forecast['lowest'];
}

export function LowestNote({ lowest }: LowestNoteProperties) {
  return (
    <Muted small>
      At its lowest, on {formatDate(lowest.date)},{' '}
      {lowest.balance < 0 ? `you’d be ${formatMoneyAmount(-lowest.balance)} short` : `you’d have ${formatMoneyAmount(lowest.balance)}`}
      {lowest.setAside > 0 ? `, and ${formatMoneyAmount(lowest.setAside)} set aside for longer targets` : ''}.
    </Muted>
  );
}
