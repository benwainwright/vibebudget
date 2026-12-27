import { nameTip } from '#src/lib/tip.ts';
import styles from './PayeeName.module.css';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { PlainButton } from '#src/components/core/PlainButton.tsx';

interface PayeeNameProperties {
  readonly payee: string;
  readonly context: Pick<RowContext, 'onPayee'>;
}

export function PayeeName({ payee, context }: PayeeNameProperties) {
  if (payee === '') {
    return null;
  }
  return (
    <span className={styles['payee']}>
      <PlainButton
        className={styles['name']}
        {...nameTip(`Show only ${payee}`)}
        onClick={() => {
          context.onPayee(payee);
        }}
      >
        {payee}
      </PlainButton>
    </span>
  );
}
