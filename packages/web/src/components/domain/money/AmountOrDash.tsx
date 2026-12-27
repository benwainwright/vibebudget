import type { Minor } from '@budget/core';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { money } from '#src/lib/format.ts';

interface AmountOrDashProperties {
  readonly amount: Minor;
  readonly show?: (amount: Minor) => string;
}

export function AmountOrDash({ amount, show = (value) => money(value) }: AmountOrDashProperties) {
  return amount === 0 ? (
    <>
      <span aria-hidden>–</span>
      <SpokenOnly>{show(0)}</SpokenOnly>
    </>
  ) : (
    <>{show(amount)}</>
  );
}
