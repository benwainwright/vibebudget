import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { RowMenu } from './RowMenu.tsx';
import {
  EditOutlined,
  FilterOutlined,
  ScheduleOutlined,
  SplitCellsOutlined,
  QuestionCircleOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import type { TransactionRowProperties } from './TransactionRow.tsx';

interface RowActionsProperties extends Pick<TransactionRowProperties, 'transaction'> {
  readonly open: (kind: 'split' | 'rule' | 'schedule' | 'edit' | 'why' | 'delete') => () => void;
}

export function RowActions({ transaction, open }: RowActionsProperties) {
  return (
    <td className={styles['cAct']}>
      <RowMenu
        label={`More for ${transaction.payee}`}
        items={[
          { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit', onClick: open('edit') },
          { key: 'rule', icon: <FilterOutlined aria-hidden />, label: 'Create a rule from this', onClick: open('rule') },
          { key: 'schedule', icon: <ScheduleOutlined aria-hidden />, label: 'Schedule this', onClick: open('schedule') },
          { key: 'split', icon: <SplitCellsOutlined aria-hidden />, label: 'Split across categories', onClick: open('split') },
          { key: 'why', icon: <QuestionCircleOutlined aria-hidden />, label: 'Why this category?', onClick: open('why') },
          { key: 'delete', icon: <DeleteOutlined aria-hidden />, label: 'Delete', danger: true, onClick: open('delete') },
        ]}
      />
    </td>
  );
}
