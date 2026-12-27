import { Input } from 'antd';
import { Field } from '#src/components/core/Field.tsx';

interface NoteFieldProperties {
  readonly value: string;
  readonly onChange: (note: string) => void;
}

export function NoteField({ value, onChange }: NoteFieldProperties) {
  return (
    <Field label="Note" optional>
      {(control) => (
        <Input.TextArea
          {...control}
          placeholder="Anything you want to remember about this"
          autoSize={{ minRows: 2 }}
          maxLength={2000}
          value={value}
          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
        />
      )}
    </Field>
  );
}
