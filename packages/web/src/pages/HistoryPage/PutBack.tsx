import { Amount } from '#src/components/domain/money/Amount.tsx';
import type { BudgetEntry } from './describe-budget.tsx';

interface PutBackProperties {
  readonly changes: BudgetEntry['changes'];
}

export function PutBack({ changes }: PutBackProperties) {
  return (
    <table className="app-table" aria-label="Put back in Ready to Assign">
      <tbody>
        {changes.map((change, index) => (
          <tr key={index}>
            <td>{change.name}</td>
            <td className="num">
              <Amount value={-change.amount} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
