import type { Transaction } from '@budget/core';
import type { RowContext } from './row-context.ts';
import type { DialogChoice } from '../TransactionDialog/TransactionDialog.tsx';
import { pressableRow } from '../../lib/pressable-row.ts';
import { CATEGORY_CELL } from './category-cell-class.ts';
import { Checkbox, Flex } from 'antd';
import { DateCells } from './DateCells/DateCells.tsx';
import { PayeeCell } from './PayeeCell/PayeeCell.tsx';
import { CategoryCell } from './CategoryCell/CategoryCell.tsx';
import { AmountCells } from './AmountCells/AmountCells.tsx';
import { RowMenu } from './RowMenu/RowMenu.tsx';
import { EditOutlined, FilterOutlined, ScheduleOutlined, SplitCellsOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { DeleteButton } from '../DeleteButton/DeleteButton.tsx';
import { deleteWarning } from './delete-warning.ts';

export function TransactionRow({
  transaction,
  context,
  inGroup = false,
}: {
  transaction: Transaction;
  context: RowContext;
  inGroup?: boolean;
}) {
  const open = (kind: NonNullable<DialogChoice>['kind']) => () => {
    context.onDialog({ kind, transaction });
  };
  const isPicked = context.picked.has(transaction.id);
  return (
    <tr
      data-testid={`transaction-${transaction.payee}`}
      className={inGroup ? 'tx-in-group' : undefined}
      {...pressableRow(() => {
        context.onPick(transaction.id, !isPicked);
      }, CATEGORY_CELL)}
    >
      <td className="c-pick">
        <Checkbox
          aria-label={`Choose ${transaction.payee}`}
          checked={isPicked}
          onChange={(event) => {
            context.onPick(transaction.id, event.target.checked);
          }}
        />
      </td>
      <DateCells date={transaction.date} accountId={transaction.accountId} context={context} />
      <PayeeCell transaction={transaction} context={context} />
      <CategoryCell transaction={transaction} context={context} />
      <AmountCells amount={transaction.amount} balance={transaction.balance} context={context} />
      <td className="c-act">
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
    </tr>
  );
}
