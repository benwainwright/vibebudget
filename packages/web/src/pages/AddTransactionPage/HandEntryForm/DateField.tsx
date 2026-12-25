import { Field } from '../../../components/Field.tsx';
import { Input } from 'antd';
import type { HandEntry } from './useHandEntryForm.ts';

type DateFieldProperties = Readonly<Pick<HandEntry, 'date' | 'setDate'>>;

export function DateField({ date, setDate }: DateFieldProperties) {
  return (
    <Field label="Date">
      {(id) => (
        <Input
          id={id}
          type="date"
          value={date}
          max="9999-12-31"
          onChange={(event) => {
            if (event.currentTarget.value) {
              setDate(event.currentTarget.value);
            }
          }}
        />
      )}
    </Field>
  );
}
