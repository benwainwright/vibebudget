import styles from '#src/components/domain/transactions/TransactionTable/TransactionTable.module.css';
import { Muted } from '#src/components/core/Muted.tsx';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';

interface PendingNoteProperties {
  readonly context: Pick<RowContext, 'columns' | 'hasMouse'>;
}

export function PendingNote({ context }: PendingNoteProperties) {
  return (
    <tr className={styles['txNote']}>
      <td colSpan={1 + context.columns.length + Number(!context.hasMouse)}>
        <Muted small>
          Pending card payments aren’t in the account’s balance or the budget until the bank settles
          them, usually within a few days. A category you choose for one is kept for when it
          settles.
        </Muted>
      </td>
    </tr>
  );
}
