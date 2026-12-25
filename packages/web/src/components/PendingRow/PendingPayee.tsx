import { hasText } from '@budget/core';
import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { PayeeName } from '#src/components/TransactionRow/PayeeName/PayeeName.tsx';
import { CameAs } from '#src/components/TransactionRow/CameAs.tsx';
import { Flex, Tag } from 'antd';
import { ScheduleTag } from '#src/components/TransactionRow/ScheduleTag.tsx';
import type { PendingRowProperties } from './PendingRow.tsx';

type PendingPayeeProperties = Readonly<Pick<PendingRowProperties, 'payment' | 'context'>>;

export function PendingPayee({ payment, context }: PendingPayeeProperties) {
  return (
    <td className={styles['cPayee']}>
      <PayeeName payee={payment.payee} listed={context.payees.has(payment.payee)} context={context} />
      <CameAs item={payment} context={context} />
      <Flex gap={4} wrap>
        <Tag>Pending</Tag>
        {hasText(payment.typedId) && (
          <Tag color="green" title="Paired with what you typed in, which it becomes when it settles">
            Typed in
          </Tag>
        )}
        {hasText(payment.recurringId) && <ScheduleTag id={payment.recurringId} name={context.scheduleName.get(payment.recurringId)} />}
      </Flex>
    </td>
  );
}
