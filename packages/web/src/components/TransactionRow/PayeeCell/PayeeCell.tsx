import type { Transaction } from '@budget/core';
import type { RowContext } from '../row-context.ts';
import { PayeeName } from '../PayeeName/PayeeName.tsx';
import { CameAs } from '../CameAs/CameAs.tsx';
import { ScheduleTag } from '../ScheduleTag/ScheduleTag.tsx';
import { Muted } from '../../Muted/Muted.tsx';
import { Typography, Flex, Tag } from 'antd';
import { PlainButton } from '../../PlainButton/PlainButton.tsx';
import { TagOutlined } from '@ant-design/icons';

export function PayeeCell({ transaction, context }: { transaction: Transaction; context: RowContext }) {
  return (
    <td className="c-payee">
      <PayeeName payee={transaction.payee} listed context={context} />
      <CameAs item={transaction} context={context} />
      {transaction.recurringId && (
        <div>
          <ScheduleTag id={transaction.recurringId} name={context.scheduleName.get(transaction.recurringId)} />
        </div>
      )}
      {transaction.memo && (
        <div>
          <Muted small>{transaction.memo}</Muted>
        </div>
      )}
      {transaction.note && (
        <Typography.Text italic style={{ display: 'block', fontSize: 12, whiteSpace: 'pre-line' }} data-testid="note">
          {transaction.note}
        </Typography.Text>
      )}
      {transaction.tags.length > 0 && (
        <Flex gap={4} wrap style={{ marginTop: 2 }}>
          {transaction.tags.map((name) => (
            <PlainButton
              key={name}
              aria-label={`Show transactions tagged ${name}`}
              onClick={() => {
                context.onTag(name);
              }}
            >
              <Tag color="blue" icon={<TagOutlined aria-hidden />} style={{ cursor: 'pointer' }}>
                {name}
              </Tag>
            </PlainButton>
          ))}
        </Flex>
      )}
    </td>
  );
}
