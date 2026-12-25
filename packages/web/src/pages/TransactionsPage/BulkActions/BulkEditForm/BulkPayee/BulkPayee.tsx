import { Field } from '../../../../../components/Field/Field.tsx';
import { Input } from 'antd';
import { TRANSFER_PAYEE } from '@budget/core';
import type { useBulkEditForm } from '../useBulkEditForm.ts';

type BulkPayeeProperties = Readonly<Pick<ReturnType<typeof useBulkEditForm>, 'isToTransfer' | 'payee' | 'setPayee'>>;

export function BulkPayee({ isToTransfer, payee, setPayee }: BulkPayeeProperties) {
  return (
    <Field label="Payee">
      {(id) => (
        <Input
          id={id}
          placeholder="Leave as it is"
          value={isToTransfer ? TRANSFER_PAYEE : payee}
          disabled={isToTransfer}
          onChange={(event) => {
            setPayee(event.currentTarget.value);
          }}
        />
      )}
    </Field>
  );
}
