import type { Minor } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface PaidInCashProperties {
  readonly amount: Minor;
}

export function PaidInCash({ amount }: PaidInCashProperties) {
  if (amount === 0) {
    return null;
  }
  return (
    <p style={{ marginTop: 12 }}>
      <Muted>
        {formatMoneyAmount(Math.abs(amount))} of this was in cash. It was paid for when you took the cash out, so it doesn’t lower what’s
        available here.
      </Muted>
    </p>
  );
}
