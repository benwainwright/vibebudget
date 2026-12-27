import { clsx } from 'clsx';
import { Checkbox } from 'antd';
import { KeyboardMenu } from '#src/components/domain/transactions/TransactionRow/KeyboardMenu/KeyboardMenu.tsx';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { TransactionRowProperties } from '#src/components/domain/transactions/TransactionRow/TransactionRow.tsx';
import tableStyles from '#src/components/domain/transactions/TransactionTable/TransactionTable.module.css';
import styles from './PickCell.module.css';

interface PickCellProperties extends Pick<TransactionRowProperties, 'transaction' | 'context'> {
  readonly isPicked: boolean;
  readonly items: readonly RowMenuItem[];
}

export function PickCell({ transaction, context, isPicked, items }: PickCellProperties) {
  return (
    <td className={clsx(tableStyles['cPick'], styles['pick'])}>
      <Checkbox
        aria-label={`Choose ${transaction.payee}`}
        checked={isPicked}
        onChange={(event) => {
          context.onPick(transaction.id, { isOn: event.target.checked, isRange: event.nativeEvent.shiftKey });
        }}
      />
      <KeyboardMenu payee={transaction.payee} items={items} context={context} />
    </td>
  );
}
