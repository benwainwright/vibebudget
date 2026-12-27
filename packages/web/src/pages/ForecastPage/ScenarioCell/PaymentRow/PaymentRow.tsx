import { hasText, type Month } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import type { CellPayment } from '#src/pages/ForecastPage/scenario/scenario.ts';
import { describePayment } from './describe-payment.ts';
import { PaymentAmount } from './PaymentAmount.tsx';
import { PaymentButtons } from './PaymentButtons.tsx';
import { PutBack } from './PutBack.tsx';

export interface PaymentRowProperties {
  readonly item: CellPayment;
  readonly month: Month;
  readonly today: string;
  readonly onEdit: () => void;
  readonly onRemove: () => void;
  readonly onPutBack: (recurringId: string) => void;
}

export function PaymentRow({
  item,
  month,
  today,
  onEdit,
  onRemove,
  onPutBack,
}: PaymentRowProperties) {
  const { name, frequency, replaced, amount, isPast, detail } = describePayment(item, today);
  const isStopped = item.kind === 'stopped';
  return (
    <Flex justify="space-between" align="center" gap={8} data-testid={`payment-${name}`}>
      <Flex vertical style={{ minWidth: 0 }}>
        <Typography.Text delete={isStopped}>{name}</Typography.Text>
        <Muted small>{detail}</Muted>
      </Flex>
      <Flex align="center" gap={4}>
        <PaymentAmount amount={amount} isStopped={isStopped} />
        {hasText(replaced) && <PutBack name={name} recurringId={replaced} onPutBack={onPutBack} />}
        <PaymentButtons
          onEdit={onEdit}
          month={month}
          onRemove={onRemove}
          kind={item.kind}
          isPast={isPast}
          name={name}
          frequency={frequency}
        />
      </Flex>
    </Flex>
  );
}
