import { PaymentButtons } from './PaymentButtons/PaymentButtons.tsx';
import type { CellPayment } from '../../scenario/scenario.ts';
import { type Month, valueFor } from '@budget/core';
import { Flex, Typography, Button } from 'antd';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import { frequencyLabel } from '../../../../lib/labels.ts';
import { dayMonth, money } from '../../../../lib/format.ts';
import { Amount } from '../../../../components/Amount/Amount.tsx';
import { RollbackOutlined } from '@ant-design/icons';

export interface PaymentRowProperties {
  readonly item: CellPayment;
  readonly month: Month;
  readonly today: string;
  readonly onEdit: () => void;
  readonly onRemove: () => void;
  readonly onPutBack: (recurringId: string) => void;
}

export function PaymentRow({ item, month, today, onEdit, onRemove, onPutBack }: PaymentRowProperties) {
  const { kind, payments } = item;
  const { name, frequency } = kind === 'own' ? item.payment : item.schedule;
  const replaced = kind === 'own' ? item.payment.recurringId : kind === 'real' ? null : item.schedule.id;
  const amounts = payments.map((payment) => payment.amount);
  const amount = amounts.includes(null) ? null : amounts.reduce<number>((sum, each) => sum + (each as number), 0);
  const isPast = frequency === 'once' && payments.every((payment) => payment.date < today);
  const note = {
    real: '',
    stopping: ' · stops or changes later',
    stopped: ' · removed',
    own: replaced ? ' · changed' : ' · only in this scenario',
  };
  return (
    <Flex justify="space-between" align="center" gap={8} data-testid={`payment-${name}`}>
      <Flex vertical style={{ minWidth: 0 }}>
        <Typography.Text delete={kind === 'stopped'}>{name}</Typography.Text>
        <Muted small>
          {frequencyLabel(frequency)} · {payments.map((payment) => dayMonth(payment.date)).join(', ')}
          {valueFor(note, kind)}
        </Muted>
      </Flex>
      <Flex align="center" gap={4}>
        {amount === null ? <Muted>Any amount</Muted> : kind === 'stopped' ? <Muted>{money(0)}</Muted> : <Amount value={amount} />}
        {replaced && (
          <Button
            type="text"
            icon={<RollbackOutlined aria-hidden />}
            aria-label={`Put ${name} back`}
            title="Put back as in your budget"
            onClick={() => {
              onPutBack(replaced);
            }}
          />
        )}
        <PaymentButtons onEdit={onEdit} month={month} onRemove={onRemove} kind={kind} isPast={isPast} name={name} frequency={frequency} />
      </Flex>
    </Flex>
  );
}
