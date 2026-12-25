import type { TargetMode } from '@budget/core';
import { Field } from '#src/components/Field.tsx';
import { Select, Flex } from 'antd';
import { Muted } from '#src/components/Muted.tsx';

interface ModeFieldProperties {
  readonly label: string;
  readonly value: TargetMode;
  readonly onChange: (mode: TargetMode) => void;
  readonly options: { readonly value: 'add' | 'refill'; readonly label: string; readonly help: string }[];
}

export function ModeField({ label, value, onChange, options }: ModeFieldProperties) {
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
