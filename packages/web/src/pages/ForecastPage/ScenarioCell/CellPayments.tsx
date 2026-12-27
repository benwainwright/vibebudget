import { Flex } from 'antd';
import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { PaymentRow } from './PaymentRow/PaymentRow.tsx';
import { removePayment, stopSchedule, restoreSchedule } from '@budget/core';
import { AddPayment } from './AddPayment.tsx';
import type { useScenarioCell } from './useScenarioCell.ts';
import type { ScenarioCellProperties } from './ScenarioCell.tsx';

type CellPaymentsProperties = Readonly<
  Pick<ReturnType<typeof useScenarioCell>, 'list' | 'edit' | 'add'> &
    Pick<ScenarioCellProperties, 'month' | 'base' | 'onChange' | 'overlay'>
>;

export function CellPayments({
  list,
  edit,
  add,
  month,
  base,
  onChange,
  overlay,
}: CellPaymentsProperties) {
  return (
    <Flex vertical gap={8}>
      <CardTitle>Payments</CardTitle>
      {list.length === 0 && <Muted>None this month.</Muted>}
      {list.map((item) => (
        <PaymentRow
          key={item.kind === 'own' ? item.payment.id : item.schedule.id}
          item={item}
          month={month}
          today={base.today}
          onEdit={() => {
            edit(item);
          }}
          onRemove={() => {
            onChange(
              item.kind === 'own'
                ? removePayment(overlay, item.payment.id)
                : stopSchedule({ overlay, schedule: item.schedule, month }),
            );
          }}
          onPutBack={(recurringId) => {
            onChange(restoreSchedule(overlay, recurringId));
          }}
        />
      ))}
      <AddPayment add={add} />
    </Flex>
  );
}
