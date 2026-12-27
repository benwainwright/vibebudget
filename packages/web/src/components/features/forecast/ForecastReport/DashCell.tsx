import type { Minor } from '@budget/core';
import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';

interface DashCellProperties {
  readonly amount: Minor;
}

export function DashCell({ amount }: DashCellProperties) {
  return (
    <td className="num">
      <AmountOrDash amount={amount} />
    </td>
  );
}
