import { TeamOutlined } from '@ant-design/icons';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { RowContext } from './row-context.ts';

export const openPayeeItems = (payee: string, { payees, openPayee }: Pick<RowContext, 'payees' | 'openPayee'>): RowMenuItem[] =>
  payees.has(payee)
    ? [
        {
          key: 'payee',
          icon: <TeamOutlined aria-hidden />,
          label: `Open ${payee} in Payees`,
          onClick: () => {
            openPayee(payee);
          },
        },
      ]
    : [];
