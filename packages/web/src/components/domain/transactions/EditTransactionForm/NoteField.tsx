import { Field } from '#src/components/core/Field.tsx';
import { Input } from 'antd';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type NoteFieldProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'note' | 'setNote'>
>;

export function NoteField({ note, setNote }: NoteFieldProperties) {
  return (
    <Field label="Note" optional>
      {(control) => (
        <Input.TextArea
          {...control}
          placeholder="Anything you want to remember about this"
          autoSize={{ minRows: 2 }}
          maxLength={2000}
          value={note}
          onChange={(event) => {
            setNote(event.currentTarget.value);
          }}
        />
      )}
    </Field>
  );
}
