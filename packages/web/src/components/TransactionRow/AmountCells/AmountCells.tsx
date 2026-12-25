import type { RowContext } from '../row-context.ts';
import { Amount } from '../../Amount/Amount.tsx';

interface AmountCellsProperties {
  readonly amount: number;
  readonly balance: number | undefined;
  readonly context: RowContext;
}

export function AmountCells({ amount, balance, context }: AmountCellsProperties) {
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
