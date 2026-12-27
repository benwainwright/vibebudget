import {
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  QuestionCircleOutlined,
  ScheduleOutlined,
  SplitCellsOutlined,
} from '@ant-design/icons';
import type { Transaction } from '@budget/core';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { RowContext } from './row-context.ts';

const ITEMS = [
  { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit' },
  { key: 'rule', icon: <FilterOutlined aria-hidden />, label: 'Add rule' },
  { key: 'schedule', icon: <ScheduleOutlined aria-hidden />, label: 'Add scheduled payment' },
  { key: 'split', icon: <SplitCellsOutlined aria-hidden />, label: 'Split across categories' },
  { key: 'why', icon: <QuestionCircleOutlined aria-hidden />, label: 'Why this category?' },
  { key: 'delete', icon: <DeleteOutlined aria-hidden />, label: 'Delete', danger: true },
] as const;

export const transactionMenu = (
  transaction: Transaction,
  { onDialog }: Pick<RowContext, 'onDialog'>,
): RowMenuItem[] =>
  ITEMS.map((item) => ({
    ...item,
    onClick: () => {
      onDialog({ kind: item.key, transaction });
    },
  }));
