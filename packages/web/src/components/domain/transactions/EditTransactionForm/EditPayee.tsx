import { PayeeField } from '#src/components/domain/transactions/PayeeField/PayeeField.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type EditPayeeProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'isTransfer' | 'payee' | 'setPayee'>
>;

export function EditPayee({ isTransfer, payee, setPayee }: EditPayeeProperties) {
  return isTransfer ? (
    <TextField label="Payee" value={payee} onChange={setPayee} disabled />
  ) : (
    <PayeeField label="Payee" value={payee} onChange={setPayee} />
  );
}
