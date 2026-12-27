import { TextField } from '#src/components/core/TextField.tsx';
import { TRANSFER_PAYEE } from '@budget/core';
import type { useBulkEditForm } from './useBulkEditForm.ts';

type BulkPayeeProperties = Readonly<
  Pick<ReturnType<typeof useBulkEditForm>, 'isToTransfer' | 'payee' | 'setPayee'>
>;

export function BulkPayee({ isToTransfer, payee, setPayee }: BulkPayeeProperties) {
  return (
    <TextField
      label="Payee"
      placeholder="Leave as it is"
      value={isToTransfer ? TRANSFER_PAYEE : payee}
      disabled={isToTransfer}
      onChange={setPayee}
    />
  );
}
