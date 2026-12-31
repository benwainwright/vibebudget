import type { Minor } from '@budget/core';
import { AmountCell } from '#src/components/features/reports/ReportTable/AmountCell/AmountCell.tsx';

interface BalanceRowProperties {
  readonly name: string;
  readonly testId: string;
  readonly balances: readonly Minor[];
  readonly strong?: boolean;
}

export function BalanceRow({ name, testId, balances, strong = false }: BalanceRowProperties) {
  return (
    <tr data-testid={testId}>
      <th scope="row" className="sticky-left">
        {name}
      </th>
      {balances.map((balance, index) => (
        <AmountCell key={index} amount={balance} strong={strong} />
      ))}
    </tr>
  );
}
