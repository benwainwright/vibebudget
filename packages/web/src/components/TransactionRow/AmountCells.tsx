import { clsx } from 'clsx';
import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import type { RowContext } from './row-context.ts';
import { Amount } from '#src/components/Amount.tsx';

interface AmountCellsProperties {
  readonly amount: number;
  readonly balance: number | undefined;
  readonly context: RowContext;
}

export function AmountCells({ amount, balance, context }: AmountCellsProperties) {
  return (
    <>
      <td className={clsx('num', styles['cAmt'])}>
        <Amount value={amount} strong />
      </td>
      {context.showBalance && (
        <td className={clsx('num', styles['cBal'])} data-testid="balance">
          {balance !== undefined && <Amount value={balance} />}
        </td>
      )}
    </>
  );
}
