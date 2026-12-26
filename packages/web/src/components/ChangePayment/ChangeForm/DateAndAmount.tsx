import { Flex } from 'antd';
import { DateField } from '#src/components/DateField/DateField.tsx';
import { TextField } from '#src/components/TextField.tsx';
import { formatDate } from '#src/lib/format.ts';
import type { useChangeForm } from './useChangeForm.ts';

type DateAndAmountProperties = Readonly<
  Pick<ReturnType<typeof useChangeForm>, 'date' | 'setDate' | 'due' | 'isComesIn' | 'amountText' | 'setAmountText' | 'isBlank' | 'size'>
>;

export function DateAndAmount({ date, setDate, due, isComesIn, amountText, setAmountText, isBlank, size }: DateAndAmountProperties) {
  return (
    <Flex gap={12}>
      <DateField
        label="Date"
        value={date}
        onChange={setDate}
        style={{ flex: 1, minWidth: 0 }}
        description={date === due ? undefined : `Usually ${formatDate(due)}`}
      />
      <TextField
        label={isComesIn ? 'Amount in' : 'Amount out'}
        inputMode="decimal"
        placeholder="Any amount"
        value={amountText}
        onChange={setAmountText}
        style={{ flex: 1, minWidth: 0 }}
        error={!isBlank && size === null ? 'Not a number' : undefined}
      />
    </Flex>
  );
}
