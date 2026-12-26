import {
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  QuestionCircleOutlined,
  ScheduleOutlined,
  SplitCellsOutlined,
} from '@ant-design/icons';
import { Dropdown } from 'antd';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';
import type { useTransactionMenu } from './useTransactionMenu.ts';

interface TransactionMenuProperties extends Pick<ReturnType<typeof useTransactionMenu>, 'closeMenu'>, Pick<RowContext, 'onDialog'> {
  readonly menu: NonNullable<ReturnType<typeof useTransactionMenu>['menu']>;
}

const ITEMS = [
  { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit' },
  { key: 'rule', icon: <FilterOutlined aria-hidden />, label: 'Create a rule from this' },
  { key: 'schedule', icon: <ScheduleOutlined aria-hidden />, label: 'Schedule this' },
  { key: 'split', icon: <SplitCellsOutlined aria-hidden />, label: 'Split across categories' },
  { key: 'why', icon: <QuestionCircleOutlined aria-hidden />, label: 'Why this category?' },
  { key: 'delete', icon: <DeleteOutlined aria-hidden />, label: 'Delete', danger: true },
] as const;

export function TransactionMenu({ menu, closeMenu, onDialog }: Readonly<TransactionMenuProperties>) {
  const { transaction, place } = menu;
  const items = ITEMS.map((item) => ({
    ...item,
    onClick: () => {
      closeMenu();
      onDialog({ kind: item.key, transaction });
    },
  }));
  return (
    <Dropdown open autoFocus trigger={['click']} placement="bottomLeft" onOpenChange={closeMenu} menu={{ items }}>
      <span style={{ position: 'fixed', width: 1, height: 1, ...place }} />
    </Dropdown>
  );
}
