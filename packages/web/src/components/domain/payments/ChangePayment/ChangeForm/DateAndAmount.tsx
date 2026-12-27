import { Flex } from 'antd';
import { DateField } from '#src/components/core/DateField/DateField.tsx';
import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { formatDate } from '#src/lib/format.ts';
import type { useChangeForm } from './useChangeForm.ts';

type DateAndAmountProperties = Readonly<
  Pick<
    ReturnType<typeof useChangeForm>,
    'date' | 'setDate' | 'due' | 'isComesIn' | 'amountText' | 'setAmountText' | 'show' | 'problems'
  >
>;

export function DateAndAmount({
  date,
  setDate,
  due,
  isComesIn,
  amountText,
  setAmountText,
  show,
  problems,
}: DateAndAmountProperties) {
  return (
    <Flex gap={12} align="flex-start">
      <DateField
        label="Date"
        value={date}
        onChange={setDate}
        style={{ flex: 1, minWidth: 0 }}
        error={show(problems.date)}
        description={date === due ? undefined : `Usually ${formatDate(due)}`}
      />
      <MoneyField
        label={isComesIn ? 'Paid in' : 'Paid out'}
        placeholder="Any amount"
        value={amountText}
        onChange={setAmountText}
        style={{ flex: 1, minWidth: 0 }}
        error={show(problems.amount)}
      />
    </Flex>
  );
}
