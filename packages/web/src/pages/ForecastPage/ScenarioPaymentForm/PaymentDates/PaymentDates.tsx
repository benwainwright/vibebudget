import { Flex } from 'antd';
import { TextField } from '../../../../components/TextField/TextField.tsx';
import { formatDate } from '../../../../lib/format.ts';
import type { useScenarioPaymentForm } from '../useScenarioPaymentForm.ts';
import type { ScenarioPaymentFormProperties } from '../ScenarioPaymentForm.tsx';

type PaymentDatesProperties = Readonly<
  Pick<ReturnType<typeof useScenarioPaymentForm>, 'isOnce' | 'date' | 'setDate' | 'payment' | 'until' | 'setUntil'> &
    Pick<ScenarioPaymentFormProperties, 'today'>
>;

export function PaymentDates({ isOnce, date, setDate, payment, until, setUntil, today }: PaymentDatesProperties) {
  return (
    <Flex gap={12}>
      <TextField
        label={isOnce ? 'Date' : 'First payment'}
        type="date"
        value={date}
        onChange={setDate}
        style={{ flex: 1, minWidth: 0 }}
        description={!isOnce && payment.date < today ? `Only counts from today, ${formatDate(today)}` : undefined}
      />
      {!isOnce && <TextField label="Ends (optional)" type="date" value={until} onChange={setUntil} style={{ flex: 1, minWidth: 0 }} />}
    </Flex>
  );
}
