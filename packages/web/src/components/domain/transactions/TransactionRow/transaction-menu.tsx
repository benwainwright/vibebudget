import {
  CheckOutlined,
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  QuestionCircleOutlined,
  ScheduleOutlined,
  SplitCellsOutlined,
} from '@ant-design/icons';
import type { Transaction } from '@budget/core';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import { isKeptByBank } from '#src/components/domain/transactions/is-kept-by-bank.ts';
import { listPayeeItems, type PayeeItemsContext } from './payee-items.tsx';
import type { RowContext } from './row-context.ts';

const ITEMS = [
  { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit' },
  { key: 'rule', icon: <FilterOutlined aria-hidden />, label: 'Add rule' },
  { key: 'schedule', icon: <ScheduleOutlined aria-hidden />, label: 'Add scheduled payment' },
  { key: 'split', icon: <SplitCellsOutlined aria-hidden />, label: 'Split across categories' },
  { key: 'why', icon: <QuestionCircleOutlined aria-hidden />, label: 'Why this category?' },
] as const;

const DELETE = { key: 'delete', icon: <DeleteOutlined aria-hidden />, label: 'Delete', danger: true } as const;

type MenuContext = PayeeItemsContext & Pick<RowContext, 'onDialog' | 'actions' | 'accounts'>;

export function listTransactionMenu(transaction: Transaction, context: MenuContext): RowMenuItem[] {
  const buildOpening = (item: (typeof ITEMS)[number] | typeof DELETE): RowMenuItem => ({
    ...item,
    onClick: () => {
      context.onDialog({ kind: item.key, transaction });
    },
  });
  const settle = {
    key: 'settle',
    icon: <CheckOutlined aria-hidden />,
    label: 'Settle now',
    onClick: () => {
      context.actions.settle(transaction);
    },
  };
  return [
    ...(transaction.pending === true ? [settle] : []),
    ...ITEMS.map((item) => buildOpening(item)),
    ...listPayeeItems(transaction.payee, context),
    ...(isKeptByBank(transaction, context.accounts) ? [] : [buildOpening(DELETE)]),
  ];
}
