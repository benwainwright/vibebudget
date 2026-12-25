import type { TargetMode } from '@budget/core';
import { Field } from '../../Field/Field.tsx';
import { Select, Flex } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';

export function ModeField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: TargetMode;
  onChange: (mode: TargetMode) => void;
  options: { value: TargetMode; label: string; help: string }[];
}) {
  return (
    <Field label={label}>
      {(id) => (
        <Select<TargetMode>
          id={id}
          value={value}
          onChange={onChange}
          options={options.map((option) => ({ value: option.value, label: option.label, help: option.help }))}
          optionRender={(option) => (
            <Flex vertical style={{ whiteSpace: 'normal' }}>
              <span>{option.label}</span>
              <Muted small>{(option.data as { help: string }).help}</Muted>
            </Flex>
          )}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
