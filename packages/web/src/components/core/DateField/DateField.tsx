import { DatePicker } from 'antd';
import dayjs from 'dayjs';
import { Field, type FieldProperties } from '#src/components/core/Field.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { hasContent } from '#src/lib/has-content.ts';
import { pickDefined } from '@budget/core';
import { useDateField } from './useDateField.ts';

const FORMATS = ['D MMM YYYY', 'YYYY-MM-DD', 'D/M/YYYY', 'D MMMM YYYY'];

export interface DateFieldProperties extends Omit<FieldProperties, 'label'> {
  readonly label: string;
  readonly value: string;
  readonly onChange: (date: string) => void;
  readonly canClear?: boolean;
  readonly disabled?: boolean;
}

export function DateField({ value, onChange, canClear = false, disabled = false, ...field }: DateFieldProperties) {
  const { isPhone, pick } = useDateField({ onChange });
  if (isPhone) {
    return <TextField {...field} type="date" value={value} onChange={onChange} disabled={disabled} />;
  }
  return (
    <Field {...field}>
      {(control) => (
        <DatePicker
          {...control}
          disabled={disabled}
          format={FORMATS}
          value={value === '' ? null : dayjs(value)}
          onChange={pick}
          onCalendarChange={pick}
          allowClear={canClear && { label: `Clear ${field.label}` }}
          style={{ width: '100%' }}
          {...pickDefined({ status: hasContent(field.error) ? ('error' as const) : undefined })}
        />
      )}
    </Field>
  );
}
