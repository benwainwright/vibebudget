import { Amount } from '../../../components/Amount.tsx';
import { whole } from '../../../lib/format.ts';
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
          <th className="sticky-left">{label}</th>
          {planned.map((plan) => (
            <td key={plan.month} className="num">
              {whole(key === 'income' ? plan.income : plan.needed)}
            </td>
          ))}
        </tr>
      ))}
      <tr>
        <th className="sticky-left">Left over</th>
        {planned.map(({ month, income, needed }) => (
          <td key={month} className="num">
            <Amount value={income - needed} strong />
          </td>
        ))}
      </tr>
    </tfoot>
  );
}
