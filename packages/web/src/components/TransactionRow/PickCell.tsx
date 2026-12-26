import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { Checkbox } from 'antd';
import type { TransactionRowProperties } from './TransactionRow.tsx';

interface PickCellProperties extends Pick<TransactionRowProperties, 'transaction' | 'context'> {
  readonly isPicked: boolean;
}

export function PickCell({ transaction, context, isPicked }: PickCellProperties) {
  return (
    <td className={styles['cPick']}>
      <Checkbox
        aria-label={`Choose ${transaction.payee}`}
        checked={isPicked}
        onChange={(event) => {
          context.onPick(transaction.id, { isOn: event.target.checked, isRange: event.nativeEvent.shiftKey });
        }}
      />
    </td>
  );
}
