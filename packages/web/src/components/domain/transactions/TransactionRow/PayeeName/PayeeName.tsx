import { nameTip, tip } from '#src/lib/tip.ts';
import styles from './PayeeName.module.css';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { Link } from 'react-router';
import { payeeLink } from '#src/lib/search-link.ts';
import { TeamOutlined } from '@ant-design/icons';

interface PayeeNameProperties {
  readonly payee: string;
  readonly listed: boolean;
  readonly context: RowContext;
}

export function PayeeName({ payee, listed, context }: PayeeNameProperties) {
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
      {listed && (
        <Link
          className={styles['payeeLink']}
          to={payeeLink(payee)}
          aria-label={`Open ${payee} in Payees`}
          {...tip('Open in Payees, to tag it')}
        >
          <TeamOutlined aria-hidden />
        </Link>
      )}
    </span>
  );
}
