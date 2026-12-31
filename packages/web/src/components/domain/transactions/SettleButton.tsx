import { addTip } from '#src/lib/tip.ts';
import type { Transaction } from '@budget/core';
import { CheckOutlined } from '@ant-design/icons';
import { Button } from 'antd';

interface SettleButtonProperties {
  readonly payment: Transaction;
  readonly onSettle: (payment: Transaction) => void;
  readonly className?: string;
}

export function SettleButton({ payment, onSettle, className = '' }: SettleButtonProperties) {
  return (
    <Button
      type="text"
      className={className}
      icon={<CheckOutlined aria-hidden />}
      aria-label={`Settle ${payment.payee} now`}
      {...addTip(
        'Settle it now, rather than waiting for the bank. It counts in the budget either way. If the bank settles it for a different amount or date, those replace these.',
      )}
      onClick={() => {
        onSettle(payment);
      }}
    />
  );
}
