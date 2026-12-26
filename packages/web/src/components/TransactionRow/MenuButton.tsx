import type { Transaction } from '@budget/core';
import { MoreOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { RowContext } from './row-context.ts';

interface MenuButtonProperties {
  readonly transaction: Transaction;
  readonly context: Pick<RowContext, 'onMenu'>;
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
        context.onMenu(transaction, { left, top });
      }}
    />
  );
}
