import type { Transaction } from '@budget/core';
import { MoreOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { RowContext } from './row-context.ts';
import { transactionMenu } from './transaction-menu.tsx';

interface MenuButtonProperties {
  readonly transaction: Transaction;
  readonly context: Pick<RowContext, 'onMenu' | 'onDialog'>;
  readonly className?: string | undefined;
}

export function MenuButton({ transaction, context, className = '' }: MenuButtonProperties) {
  return (
    <Button
      type="text"
      className={className}
      icon={<MoreOutlined aria-hidden />}
      aria-label={`More for ${transaction.payee}`}
      aria-haspopup="menu"
      onClick={(event) => {
        const { left, bottom: top } = event.currentTarget.getBoundingClientRect();
        context.onMenu(transactionMenu(transaction, context), { left, top });
      }}
    />
  );
}
