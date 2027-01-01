import { computeActivityWithCash } from '#src/budget/activity-with-cash.ts';
import type { GroupTotals } from '#src/budget/shown-groups.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface HiddenMoneyProperties {
  readonly totals: GroupTotals;
}

export function HiddenMoney({ totals }: HiddenMoneyProperties) {
  return (
    totals.available !== 0 && (
      <tr>
        <th scope="row">
          <Muted>In hidden categories</Muted>
        </th>
        <td className="num">
          <AmountOrDash amount={totals.assigned} />
        </td>
        <td className="num hide-narrow">
          <AmountOrDash amount={computeActivityWithCash(totals)} />
        </td>
        <td className="num">{formatMoneyAmount(totals.available)}</td>
      </tr>
    )
  );
}
