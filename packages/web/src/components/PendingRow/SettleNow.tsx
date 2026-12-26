import { SettleButton } from '#src/components/SettleButton.tsx';
import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import type { PendingRowProperties } from './PendingRow.tsx';

type SettleNowProperties = Readonly<Pick<PendingRowProperties, 'payment' | 'context'>>;

export function SettleNow({ payment, context }: SettleNowProperties) {
  return (
    <td className={styles['cAct']}>
      <SettleButton payment={payment} onSettle={context.actions.settle} />
    </td>
  );
}
