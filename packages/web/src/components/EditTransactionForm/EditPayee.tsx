import { PayeeField } from '#src/components/PayeeField/PayeeField.tsx';
import { TextField } from '#src/components/TextField.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type EditPayeeProperties = Readonly<Pick<ReturnType<typeof useEditTransactionForm>, 'isTransfer' | 'payee' | 'setPayee'>>;

export function EditPayee({ isTransfer, payee, setPayee }: EditPayeeProperties) {
  return isTransfer ? (
    <TextField label="Paid to" value={payee} onChange={setPayee} disabled />
  ) : (
    <PayeeField label="Paid to" value={payee} onChange={setPayee} />
  );
}
