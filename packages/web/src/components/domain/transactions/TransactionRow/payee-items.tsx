import { TagsOutlined, TeamOutlined } from '@ant-design/icons';
import { TRANSFER_PAYEE } from '@budget/core';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { RowContext } from './row-context.ts';

export type PayeeItemsContext = Pick<RowContext, 'payees' | 'openPayee' | 'onTagPayee'>;

export function payeeItems(payee: string, { payees, openPayee, onTagPayee }: PayeeItemsContext): RowMenuItem[] {
  if (!payees.has(payee)) {
    return [];
  }
  const tag = {
    key: 'tag',
    icon: <TagsOutlined aria-hidden />,
    label: `Tag ${payee}`,
    onClick: () => {
      onTagPayee(payee);
    },
  };
  const open = {
    key: 'payee',
    icon: <TeamOutlined aria-hidden />,
    label: `Open ${payee} in Payees`,
    onClick: () => {
      openPayee(payee);
    },
  };
  return payee === TRANSFER_PAYEE ? [open] : [tag, open];
}
