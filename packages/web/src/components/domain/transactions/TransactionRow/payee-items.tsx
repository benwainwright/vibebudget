import { TagsOutlined, TeamOutlined } from '@ant-design/icons';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { RowContext } from './row-context.ts';

export type PayeeItemsContext = Pick<RowContext, 'payees' | 'openPayee' | 'onTagPayee'>;

export function listPayeeItems(payee: string, { payees, openPayee, onTagPayee }: PayeeItemsContext): RowMenuItem[] {
  if (!payees.has(payee)) {
    return [];
  }
  return [
    {
      key: 'tag',
      icon: <TagsOutlined aria-hidden />,
      label: `Tag ${payee}`,
      onClick: () => {
        onTagPayee(payee);
      },
    },
    {
      key: 'payee',
      icon: <TeamOutlined aria-hidden />,
      label: `Open ${payee} in Payees`,
      onClick: () => {
        openPayee(payee);
      },
    },
  ];
}
