import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { Muted } from '#src/components/Muted.tsx';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';

const COLUMNS_ALWAYS_SHOWN = 6;

interface PendingNoteProperties {
  readonly context: Pick<RowContext, 'showAccount' | 'showBalance'>;
}

export function PendingNote({ context }: PendingNoteProperties) {
  return (
    <tr className={styles['txNote']}>
      <td colSpan={COLUMNS_ALWAYS_SHOWN + Number(context.showAccount) + Number(context.showBalance)}>
        <Muted small>
          Pending card payments aren’t in the account’s balance or the budget until the bank settles them, usually within a few days. A
          category you choose for one is kept for when it settles.
        </Muted>
      </td>
    </tr>
  );
}
