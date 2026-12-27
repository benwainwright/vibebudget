import { Flex } from 'antd';
import { DateField } from '#src/components/core/DateField/DateField.tsx';
import { formatDate } from '#src/lib/format.ts';
import type { useScenarioPaymentForm } from './useScenarioPaymentForm.ts';
import type { ScenarioPaymentFormProperties } from './ScenarioPaymentForm.tsx';

type PaymentDatesProperties = Readonly<
  Pick<
    ReturnType<typeof useScenarioPaymentForm>,
    'isOnce' | 'date' | 'setDate' | 'payment' | 'until' | 'setUntil' | 'problems' | 'show'
  > &
    Pick<ScenarioPaymentFormProperties, 'today'>
>;

export function PaymentDates({
  isOnce,
  date,
  setDate,
  payment,
  until,
  setUntil,
  problems,
  show,
  today,
}: PaymentDatesProperties) {
  return (
    <Flex gap={12}>
      <DateField
        label={isOnce ? 'Date' : 'First payment'}
        canClear
        value={date}
        onChange={setDate}
        style={{ flex: 1, minWidth: 0 }}
        error={show(problems.date)}
        description={
          !isOnce && payment.date < today
            ? `Only counts from today, ${formatDate(today)}`
            : undefined
        }
      />
      {!isOnce && (
        <DateField
          label="Ends"
          optional
          canClear
          value={until}
          onChange={setUntil}
          error={show(problems.until)}
          style={{ flex: 1, minWidth: 0 }}
        />
      )}
    </Flex>
  );
}
