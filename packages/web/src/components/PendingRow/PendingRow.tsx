import { type PendingTransaction, SPLIT_CATEGORY_ID } from '@budget/core';
import type { RowContext } from '../TransactionRow/row-context.ts';
import { pressableRow } from '../../lib/pressable-row.ts';
import { CATEGORY_CELL } from '../TransactionRow/category-cell-class.ts';
import { DateCells } from '../TransactionRow/DateCells/DateCells.tsx';
import { PayeeName } from '../TransactionRow/PayeeName/PayeeName.tsx';
import { CameAs } from '../TransactionRow/CameAs/CameAs.tsx';
import { Flex, Tag, Button } from 'antd';
import { ScheduleTag } from '../TransactionRow/ScheduleTag/ScheduleTag.tsx';
import { Muted } from '../Muted/Muted.tsx';
import { LazyCategorySelect } from '../LazyCategorySelect/LazyCategorySelect.tsx';
import { toChoice, fromChoice } from '../CategorySelect/category-options.tsx';
import { transferTargets } from '../TransactionRow/transfer-targets.ts';
import { AmountCells } from '../TransactionRow/AmountCells/AmountCells.tsx';
import { CheckOutlined } from '@ant-design/icons';

export function PendingRow({
  payment,
  balance,
  context,
}: {
  payment: PendingTransaction;
  balance?: number | undefined;
  context: RowContext;
}) {
  return (
    <tr
      data-testid={`pending-${payment.payee}`}
      className="app-table-muted"
      {...(payment.payee &&
        pressableRow(() => {
          context.onPayee(payment.payee);
        }, `${CATEGORY_CELL}, .c-act`))}
    >
      <td className="c-pick" />
      <DateCells date={payment.date} accountId={payment.accountId} context={context} />
      <td className="c-payee">
        <PayeeName payee={payment.payee} listed={context.payees.has(payment.payee)} context={context} />
        <CameAs item={payment} context={context} />
        <Flex gap={4} wrap>
          <Tag>Pending</Tag>
          {payment.typedId && (
            <Tag color="green" title="Paired with what you typed in, which it becomes when it settles">
              Typed in
            </Tag>
          )}
          {payment.recurringId && <ScheduleTag id={payment.recurringId} name={context.scheduleName.get(payment.recurringId)} />}
        </Flex>
      </td>
      <td className="c-cat">
        {payment.categoryId === SPLIT_CATEGORY_ID ? (
          <Muted small>Split</Muted>
        ) : (
          <LazyCategorySelect
            label={`Category for pending ${payment.payee}`}
            value={toChoice(payment.categoryId, payment.transferAccountId)}
            groups={context.groups}
            categories={context.categories}
            accounts={context.accounts}
            transferAccounts={transferTargets(context.accounts, payment.accountId)}
            onChange={(choice) => {
              context.actions.categorisePending(payment, fromChoice(choice));
            }}
          />
        )}
      </td>
      <AmountCells amount={payment.amount} balance={balance} context={context} />
      <td className="c-act">
        <Button
          type="text"
          icon={<CheckOutlined aria-hidden />}
          aria-label={`Settle ${payment.payee} now`}
          title="Settle it now, rather than waiting for the bank. If the bank settles it for a different amount or date, those replace these."
          onClick={() => {
            context.actions.settle(payment);
          }}
        />
      </td>
    </tr>
  );
}
