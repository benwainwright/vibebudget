import { CheckOutlined, SearchOutlined } from '@ant-design/icons';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import { openPayeeItems } from '#src/components/domain/transactions/TransactionRow/open-payee-item.tsx';
import type { PendingRowProperties } from './PendingRow.tsx';

export function pendingMenu({ payment, context }: Pick<PendingRowProperties, 'payment' | 'context'>): RowMenuItem[] {
  const { payee } = payment;
  const settle = {
    key: 'settle',
    icon: <CheckOutlined aria-hidden />,
    label: 'Settle now',
    onClick: () => {
      context.actions.settle(payment);
    },
  };
  const show = {
    key: 'show',
    icon: <SearchOutlined aria-hidden />,
    label: `Show only ${payee}`,
    onClick: () => {
      context.onPayee(payee);
    },
  };
  return payee === '' ? [settle] : [settle, show, ...openPayeeItems(payee, context)];
}
