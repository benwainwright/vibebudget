import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import type { RowContext } from './row-context.ts';
import { formatDate } from '#src/lib/format.ts';

interface DateCellsProperties {
  readonly date: string;
  readonly accountId: string;
  readonly context: RowContext;
}

export function DateCells({ date, accountId, context }: DateCellsProperties) {
  return (
    <>
      <td className={styles['cDate']} style={{ whiteSpace: 'nowrap' }}>
        {formatDate(date)}
      </td>
      {context.showAccount && <td className={styles['cAccount']}>{context.accountName.get(accountId)}</td>}
    </>
  );
}
