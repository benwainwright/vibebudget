import { Flex } from 'antd';
import { TextField } from '#src/components/TextField.tsx';
import { PayeeField } from '#src/components/PayeeField/PayeeField.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type DateAndPayeeProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'date' | 'setDate' | 'isTransfer' | 'payee' | 'setPayee'>
>;

export function DateAndPayee({ date, setDate, isTransfer, payee, setPayee }: DateAndPayeeProperties) {
  return (
    <Flex gap={12} align="flex-start">
      <TextField label="Date" type="date" value={date} onChange={setDate} required style={{ flex: 1 }} />
      {isTransfer ? (
        <TextField label="Payee" value={payee} onChange={setPayee} disabled style={{ flex: 1 }} />
      ) : (
        <PayeeField label="Payee" value={payee} onChange={setPayee} style={{ flex: 1 }} />
      )}
    </Flex>
  );
}
