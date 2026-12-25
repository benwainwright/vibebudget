import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { Flex } from 'antd';
import { RowMenu } from './RowMenu.tsx';
import { EditOutlined, FilterOutlined, ScheduleOutlined, SplitCellsOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { DeleteButton } from '#src/components/DeleteButton/DeleteButton.tsx';
import { deleteWarning } from './delete-warning.ts';
import type { TransactionRowProperties } from './TransactionRow.tsx';

interface RowActionsProperties extends Pick<TransactionRowProperties, 'transaction' | 'context'> {
  readonly open: (kind: 'split' | 'rule' | 'schedule' | 'edit' | 'why') => () => void;
}

export function RowActions({ transaction, context, open }: RowActionsProperties) {
  return (
    <td className={styles['cAct']}>
      <Flex gap={2}>
        <RowMenu
          label={`More for ${transaction.payee}`}
          items={[
            { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit', onClick: open('edit') },
            { key: 'rule', icon: <FilterOutlined aria-hidden />, label: 'Create a rule from this', onClick: open('rule') },
            { key: 'schedule', icon: <ScheduleOutlined aria-hidden />, label: 'Schedule this', onClick: open('schedule') },
            { key: 'split', icon: <SplitCellsOutlined aria-hidden />, label: 'Split across categories', onClick: open('split') },
            { key: 'why', icon: <QuestionCircleOutlined aria-hidden />, label: 'Why this category?', onClick: open('why') },
          ]}
        />
        <DeleteButton
          label={`Delete ${transaction.payee}`}
          warning={deleteWarning(transaction, context.accounts)}
          onConfirm={() => {
            context.actions.remove(transaction);
          }}
        />
      </Flex>
    </td>
  );
}
