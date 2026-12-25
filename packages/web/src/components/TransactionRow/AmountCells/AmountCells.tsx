import type { RowContext } from '../row-context.ts';
import { Amount } from '../../Amount/Amount.tsx';

export function AmountCells({ amount, balance, context }: { amount: number; balance: number | undefined; context: RowContext }) {
  return (
    <>
      <td className="num c-amt">
        <Amount value={amount} strong />
      </td>
      {context.showBalance && (
        <td className="num c-bal" data-testid="balance">
          {balance !== undefined && <Amount value={balance} />}
        </td>
      )}
    </>
  );
}
