import { tip } from '#src/lib/tip.ts';
import type { PendingTransaction } from '@budget/core';
import { CheckOutlined } from '@ant-design/icons';
import { Button } from 'antd';

interface SettleButtonProperties {
  readonly payment: PendingTransaction;
  readonly onSettle: (payment: PendingTransaction) => void;
  readonly className?: string;
}

export function SettleButton({ payment, onSettle, className = '' }: SettleButtonProperties) {
  return (
    <Button
      type="text"
      className={className}
      icon={<CheckOutlined aria-hidden />}
      aria-label={`Settle ${payment.payee} now`}
      {...tip(
        'Settle it now, rather than waiting for the bank. If the bank settles it for a different amount or date, those replace these.',
      )}
      onClick={() => {
        onSettle(payment);
      }}
    />
  );
}
