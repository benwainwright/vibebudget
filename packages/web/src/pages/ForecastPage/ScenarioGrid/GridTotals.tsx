import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { formatWhole } from '#src/lib/format.ts';
import type { PlannedMonth } from './useScenarioGrid.ts';

interface GridTotalsProperties {
  readonly planned: readonly PlannedMonth[];
}

const TOTALS = [
  { key: 'income', label: 'Coming in' },
  { key: 'needed', label: 'Needed' },
] as const;

export function GridTotals({ planned }: GridTotalsProperties) {
  return (
    <tfoot>
      {TOTALS.map(({ key, label }) => (
        <tr key={key}>
          <th scope="row" className="sticky-left">
            {label}
          </th>
          {planned.map((plan) => (
            <td key={plan.month} className="num">
              <AmountOrDash amount={key === 'income' ? plan.income : plan.needed} show={formatWhole} />
            </td>
          ))}
        </tr>
      ))}
      <tr>
        <th scope="row" className="sticky-left">
          Left over
        </th>
        {planned.map(({ month, income, needed }) => (
          <td key={month} className="num">
            <Amount value={income - needed} show={formatWhole} strong />
          </td>
        ))}
      </tr>
    </tfoot>
  );
}
