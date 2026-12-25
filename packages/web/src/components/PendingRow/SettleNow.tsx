import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { Button } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import type { PendingRowProperties } from './PendingRow.tsx';

type SettleNowProperties = Readonly<Pick<PendingRowProperties, 'payment' | 'context'>>;

export function SettleNow({ payment, context }: SettleNowProperties) {
  return (
    <td className={styles['cAct']}>
      <Button
        type="text"
        icon={<CheckOutlined aria-hidden />}
        aria-label={`Settle ${payment.payee} now`}
        title="Settle it now, rather than waiting for the bank. If the bank settles it for a different amount or date, those replace these."
        onClick={() => {
          context.actions.settle(payment);
        }}
      />
    </td>
  );
}
