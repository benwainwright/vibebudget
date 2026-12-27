import { clsx } from 'clsx';
import { Checkbox } from 'antd';
import { MenuButton } from '#src/components/domain/transactions/TransactionRow/MenuButton.tsx';
import type { TransactionRowProperties } from '#src/components/domain/transactions/TransactionRow/TransactionRow.tsx';
import tableStyles from '#src/components/domain/transactions/TransactionTable/TransactionTable.module.css';
import styles from './PickCell.module.css';

interface PickCellProperties extends Pick<TransactionRowProperties, 'transaction' | 'context'> {
  readonly isPicked: boolean;
}

export function PickCell({ transaction, context, isPicked }: PickCellProperties) {
  return (
    <td className={clsx(tableStyles['cPick'], styles['pick'])}>
      <Checkbox
        aria-label={`Choose ${transaction.payee}`}
        checked={isPicked}
        onChange={(event) => {
          context.onPick(transaction.id, {
            isOn: event.target.checked,
            isRange: event.nativeEvent.shiftKey,
          });
        }}
      />
      {context.hasMouse && (
        <MenuButton transaction={transaction} context={context} className={styles['menu']} />
      )}
    </td>
  );
}
